import { normalizePath, parseTimestampMs } from "./log-utils";
import type {
  EndpointStats,
  Filters,
  LogData,
  ParsedLogLine,
  ParseDiagnostics,
  RequestTimingStats,
  StatusCodeCounts,
  SuspiciousIpInfo,
  TimelinePoint,
} from "./types";

const createStatusCounts = (): StatusCodeCounts => ({
  "1xx": 0,
  "2xx": 0,
  "3xx": 0,
  "4xx": 0,
  "5xx": 0,
});

const statusBucket = (status: string): string => `${status[0]}xx`;

const incrementStatus = (counts: StatusCodeCounts, status: string): void => {
  const key = statusBucket(status);
  counts[key] = (counts[key] ?? 0) + 1;
};

const timestampCache = new WeakMap<ParsedLogLine, number | null>();
const pathCache = new WeakMap<ParsedLogLine, string>();

function getTimestampMs(line: ParsedLogLine): number | null {
  if (timestampCache.has(line)) return timestampCache.get(line) ?? null;
  const parsed = parseTimestampMs(line.timestamp);
  timestampCache.set(line, parsed);
  return parsed;
}

function getNormalizedPath(line: ParsedLogLine): string {
  if (pathCache.has(line)) return pathCache.get(line) ?? "/";
  const normalized = normalizePath(line.path || "/");
  pathCache.set(line, normalized);
  return normalized;
}

const BUCKET_CANDIDATES = [
  60_000,
  5 * 60_000,
  15 * 60_000,
  60 * 60_000,
  6 * 60 * 60_000,
  24 * 60 * 60_000,
  7 * 24 * 60 * 60_000,
];

function chooseBucketMs(spanMs: number): number {
  const span = Math.max(0, spanMs);
  for (const bucketMs of BUCKET_CANDIDATES) {
    if (Math.floor(span / bucketMs) + 1 <= 180) return bucketMs;
  }
  let bucketMs = BUCKET_CANDIDATES[BUCKET_CANDIDATES.length - 1];
  while (Math.floor(span / bucketMs) + 1 > 300) bucketMs *= 2;
  return bucketMs;
}

function parseFilterTimestamp(value: string | undefined): number | null {
  if (!value) return null;
  const numeric = Number(value);
  return Number.isFinite(numeric) ? numeric : null;
}

function roundMs(value: number): number {
  return Math.round(value * 10) / 10;
}

function percentile(sorted: number[], ratio: number): number {
  if (sorted.length === 0) return 0;
  const index = Math.min(
    sorted.length - 1,
    Math.max(0, Math.ceil(ratio * sorted.length) - 1)
  );
  return sorted[index];
}

function matchesFilters(line: ParsedLogLine, filters: Filters): boolean {
  for (const [key, value] of Object.entries(filters)) {
    if (!value) continue;

    if (key === "from" || key === "to") {
      const bound = parseFilterTimestamp(value);
      if (bound === null) continue;
      const timestampMs = getTimestampMs(line);
      if (timestampMs === null) return false;
      if (key === "from" && timestampMs < bound) return false;
      if (key === "to" && timestampMs > bound) return false;
    } else if (key === "status") {
      const status = line.status?.toString() ?? "";
      const matches = value.endsWith("xx")
        ? status.startsWith(value.slice(0, 1))
        : status === value;
      if (!matches) return false;
    } else if (key === "method") {
      if (!line.method || line.method.toLowerCase() !== value.toLowerCase()) {
        return false;
      }
    } else if (key === "ipAddress") {
      if (line.ipAddress !== value) return false;
    } else if (key === "attackType") {
      if (line.attackType !== value) return false;
    } else if (key === "path") {
      if (getNormalizedPath(line) !== value) return false;
    } else if (key === "referer") {
      if (line.referer !== value) return false;
    } else if (
      (line as unknown as Record<string, unknown>)[key] !== value
    ) {
      return false;
    }
  }

  return true;
}

export function filterParsedLines(
  parsedLines: ParsedLogLine[],
  filters: Filters = {}
): ParsedLogLine[] {
  return parsedLines.filter((line) => matchesFilters(line, filters));
}

interface EndpointAccumulator {
  requests: number;
  clientErrors: number;
  serverErrors: number;
  attacks: number;
  bytes: number;
  timings: number[];
}

export const aggregateLogData = (
  parsedLines: ParsedLogLine[],
  filters: Filters = {},
  diagnostics?: ParseDiagnostics
): LogData => {
  let dataStartMs = Number.POSITIVE_INFINITY;
  let dataEndMs = Number.NEGATIVE_INFINITY;
  for (const line of parsedLines) {
    const timestampMs = getTimestampMs(line);
    if (timestampMs === null) continue;
    if (timestampMs < dataStartMs) dataStartMs = timestampMs;
    if (timestampMs > dataEndMs) dataEndMs = timestampMs;
  }
  const timeRange =
    dataStartMs <= dataEndMs
      ? { startMs: dataStartMs, endMs: dataEndMs }
      : null;

  const fromFilter = parseFilterTimestamp(filters.from);
  const toFilter = parseFilterTimestamp(filters.to);
  let timelineStart: number | null = null;
  let timelineEnd: number | null = null;
  let bucketMs = 0;
  let firstBucket = 0;
  let timeline: TimelinePoint[] = [];

  if (timeRange) {
    timelineStart =
      fromFilter !== null
        ? Math.min(Math.max(fromFilter, timeRange.startMs), timeRange.endMs)
        : timeRange.startMs;
    timelineEnd =
      toFilter !== null
        ? Math.max(Math.min(toFilter, timeRange.endMs), timeRange.startMs)
        : timeRange.endMs;
    if (timelineStart > timelineEnd) timelineEnd = timelineStart;

    bucketMs = chooseBucketMs(timelineEnd - timelineStart);
    firstBucket = Math.floor(timelineStart / bucketMs) * bucketMs;
    const bucketCount = Math.floor((timelineEnd - firstBucket) / bucketMs) + 1;
    timeline = Array.from({ length: bucketCount }, (_, index) => ({
      startMs: firstBucket + index * bucketMs,
      count: 0,
      clientErrors: 0,
      serverErrors: 0,
      attacks: 0,
    }));
  }

  const stats = {
    requestStats: {
      totalRequests: 0,
      uniqueIPs: new Set<string>(),
      totalAttackAttempts: 0,
      parseErrors: 0,
    },
    httpMethods: {} as Record<string, number>,
    statusCodes: createStatusCounts(),
    statusCodeCounts: {} as Record<string, number>,
    attackDistribution: {} as Record<string, number>,
    recentAttacks: [] as LogData["recentAttacks"],
    ipStats: {
      requestCounts: {} as Record<string, number>,
      attackCounts: {} as Record<string, number>,
      statusCodes: {} as Record<string, StatusCodeCounts>,
      methods: {} as Record<string, Record<string, number>>,
      bandwidthUsage: {} as Record<string, number>,
      lastSeen: {} as Record<string, string>,
      userAgents: {} as Record<string, Set<string>>,
      paths: {} as Record<string, Set<string>>,
    },
    referrerCounts: {} as Record<string, number>,
    requestedUrlCounts: {} as Record<string, number>,
  };

  const endpointAccumulators = new Map<string, EndpointAccumulator>();
  const allTimings: number[] = [];

  const initIpStats = (ip: string): void => {
    if (stats.ipStats.requestCounts[ip] !== undefined) return;

    stats.ipStats.requestCounts[ip] = 0;
    stats.ipStats.attackCounts[ip] = 0;
    stats.ipStats.statusCodes[ip] = createStatusCounts();
    stats.ipStats.methods[ip] = {};
    stats.ipStats.bandwidthUsage[ip] = 0;
    stats.ipStats.userAgents[ip] = new Set<string>();
    stats.ipStats.paths[ip] = new Set<string>();
  };

  for (const parsedLine of parsedLines) {
    if (!matchesFilters(parsedLine, filters)) continue;

    const {
      ipAddress,
      remoteUser,
      timestamp,
      method,
      path,
      status,
      bodyBytesSent,
      referer,
      userAgent,
      attackType,
    } = parsedLine;

    if (!ipAddress || !method || !status) continue;

    initIpStats(ipAddress);
    const bytes = parseInt(bodyBytesSent, 10) || 0;
    const normalizedPath = getNormalizedPath(parsedLine);
    const isClientError = status.startsWith("4");
    const isServerError = status.startsWith("5");

    stats.ipStats.requestCounts[ipAddress]++;
    stats.ipStats.bandwidthUsage[ipAddress] += bytes;
    stats.ipStats.lastSeen[ipAddress] = timestamp;
    stats.ipStats.paths[ipAddress].add(normalizedPath);
    stats.ipStats.methods[ipAddress][method] =
      (stats.ipStats.methods[ipAddress][method] || 0) + 1;
    incrementStatus(stats.ipStats.statusCodes[ipAddress], status);

    if (userAgent) {
      stats.ipStats.userAgents[ipAddress].add(userAgent);
    }
    if (referer && referer !== "-") {
      stats.referrerCounts[referer] = (stats.referrerCounts[referer] || 0) + 1;
    }

    stats.requestStats.totalRequests++;
    stats.requestStats.uniqueIPs.add(ipAddress);
    stats.httpMethods[method] = (stats.httpMethods[method] || 0) + 1;
    incrementStatus(stats.statusCodes, status);
    stats.statusCodeCounts[status] = (stats.statusCodeCounts[status] || 0) + 1;
    stats.requestedUrlCounts[normalizedPath] =
      (stats.requestedUrlCounts[normalizedPath] || 0) + 1;

    const endpoint =
      endpointAccumulators.get(normalizedPath) ??
      ({
        requests: 0,
        clientErrors: 0,
        serverErrors: 0,
        attacks: 0,
        bytes: 0,
        timings: [],
      } satisfies EndpointAccumulator);
    endpoint.requests++;
    endpoint.bytes += bytes;
    if (isClientError) endpoint.clientErrors++;
    if (isServerError) endpoint.serverErrors++;
    endpointAccumulators.set(normalizedPath, endpoint);

    if (
      typeof parsedLine.requestTimeMs === "number" &&
      Number.isFinite(parsedLine.requestTimeMs) &&
      parsedLine.requestTimeMs >= 0
    ) {
      allTimings.push(parsedLine.requestTimeMs);
      endpoint.timings.push(parsedLine.requestTimeMs);
    }

    const timestampMs = getTimestampMs(parsedLine);
    let timelinePoint: TimelinePoint | null = null;
    if (timestampMs !== null && timeline.length > 0 && bucketMs > 0) {
      const bucketIndex = Math.floor((timestampMs - firstBucket) / bucketMs);
      if (bucketIndex >= 0 && bucketIndex < timeline.length) {
        timelinePoint = timeline[bucketIndex];
        timelinePoint.count++;
        if (isClientError) timelinePoint.clientErrors++;
        if (isServerError) timelinePoint.serverErrors++;
      }
    }

    if (attackType) {
      stats.attackDistribution[attackType] =
        (stats.attackDistribution[attackType] || 0) + 1;
      stats.requestStats.totalAttackAttempts++;
      stats.ipStats.attackCounts[ipAddress]++;
      endpoint.attacks++;
      if (timelinePoint) timelinePoint.attacks++;

      stats.recentAttacks.push({
        timestamp,
        ipAddress,
        remoteUser,
        attackType,
        requestPath: path,
        fullPath: parsedLine.fullPath,
        method,
      });
    }
  }

  const suspiciousIps = Object.entries(stats.ipStats.attackCounts)
    .filter(([, count]) => count > 0)
    .sort(([, a], [, b]) => b - a)
    .reduce<Record<string, SuspiciousIpInfo>>((acc, [ip, count]) => {
      acc[ip] = {
        attackCount: count,
        requestCount: stats.ipStats.requestCounts[ip],
        lastSeen: stats.ipStats.lastSeen[ip],
        uniquePaths: stats.ipStats.paths[ip]?.size || 0,
        uniqueUserAgents: stats.ipStats.userAgents[ip]?.size || 0,
        bandwidthUsage: stats.ipStats.bandwidthUsage[ip],
        methods: stats.ipStats.methods[ip],
        statusCodes: stats.ipStats.statusCodes[ip],
      };
      return acc;
    }, {});

  const endpoints: Record<string, EndpointStats> = {};
  for (const [path, accumulator] of endpointAccumulators) {
    const sortedTimings = accumulator.timings.slice().sort((a, b) => a - b);
    const averageMs =
      sortedTimings.length > 0
        ? sortedTimings.reduce((sum, value) => sum + value, 0) /
          sortedTimings.length
        : null;
    endpoints[path] = {
      requests: accumulator.requests,
      clientErrors: accumulator.clientErrors,
      serverErrors: accumulator.serverErrors,
      attacks: accumulator.attacks,
      bytes: accumulator.bytes,
      timingCount: sortedTimings.length,
      averageMs: averageMs === null ? null : roundMs(averageMs),
      p95Ms:
        sortedTimings.length > 0
          ? roundMs(percentile(sortedTimings, 0.95))
          : null,
      maxMs:
        sortedTimings.length > 0
          ? roundMs(sortedTimings[sortedTimings.length - 1])
          : null,
    };
  }

  let requestTiming: RequestTimingStats | null = null;
  if (allTimings.length > 0) {
    const sorted = allTimings.slice().sort((a, b) => a - b);
    const total = sorted.reduce((sum, value) => sum + value, 0);
    requestTiming = {
      count: sorted.length,
      averageMs: roundMs(total / sorted.length),
      p50Ms: roundMs(percentile(sorted, 0.5)),
      p95Ms: roundMs(percentile(sorted, 0.95)),
      p99Ms: roundMs(percentile(sorted, 0.99)),
      maxMs: roundMs(sorted[sorted.length - 1]),
    };
  }

  const parseDiagnostics: ParseDiagnostics = diagnostics
    ? {
        ...diagnostics,
        sampleInvalidLines: [...diagnostics.sampleInvalidLines],
      }
    : {
        totalLines: parsedLines.length,
        parsedLines: parsedLines.length,
        malformedLines: 0,
        unsupportedMethodLines: 0,
        ignoredBlankLines: 0,
        sampleInvalidLines: [],
      };

  return {
    requestStats: {
      ...stats.requestStats,
      uniqueIPs: stats.requestStats.uniqueIPs.size,
      parseErrors:
        parseDiagnostics.malformedLines +
        parseDiagnostics.unsupportedMethodLines,
    },
    httpMethods: stats.httpMethods,
    statusCodes: stats.statusCodes,
    statusCodeCounts: stats.statusCodeCounts,
    attackDistribution: stats.attackDistribution,
    timeline,
    bucketMs,
    timeRange,
    topIp: Object.fromEntries(
      Object.entries(stats.ipStats.requestCounts)
        .sort(([, a], [, b]) => b - a)
        .slice(0, 10)
    ),
    topReferrers: Object.fromEntries(
      Object.entries(stats.referrerCounts)
        .sort(([, a], [, b]) => b - a)
        .slice(0, 10)
    ),
    topRequestedUrls: Object.fromEntries(
      Object.entries(stats.requestedUrlCounts)
        .sort(([, a], [, b]) => b - a)
        .slice(0, 10)
    ),
    endpoints,
    requestTiming,
    suspiciousIps,
    recentAttacks: stats.recentAttacks.slice(-100).reverse(),
    parseDiagnostics,
  };
};
