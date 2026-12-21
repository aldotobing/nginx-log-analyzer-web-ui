import type {
  Filters,
  LogData,
  ParsedLogLine,
  StatusCodeCounts,
  SuspiciousIpInfo,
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

const parseHour = (timestamp: string): number | null => {
  const match = timestamp.match(
    /\d{2}\/[A-Za-z]{3}\/\d{4}:(\d{2}):\d{2}:\d{2}/
  );
  if (!match) return null;

  const hour = Number(match[1]);
  return hour >= 0 && hour < 24 ? hour : null;
};

const matchesFilters = (line: ParsedLogLine, filters: Filters): boolean => {
  for (const [key, value] of Object.entries(filters)) {
    if (!value) continue;

    if (key === "status") {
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
      if (line.path !== value) return false;
    } else if (key === "referer") {
      if (line.referer !== value) return false;
    } else if (
      (line as unknown as Record<string, unknown>)[key] !== value
    ) {
      return false;
    }
  }

  return true;
};

export const aggregateLogData = (
  parsedLines: ParsedLogLine[],
  filters: Filters = {}
): LogData => {
  const stats = {
    requestStats: {
      totalRequests: 0,
      uniqueIPs: new Set<string>(),
      totalAttackAttempts: 0,
      parseErrors: 0,
    },
    httpMethods: {} as Record<string, number>,
    statusCodes: createStatusCounts(),
    attackDistribution: {
      "SQL Injection": 0,
      XSS: 0,
      "Command Injection": 0,
      "Directory Traversal": 0,
      "Brute Force": 0,
    } as Record<string, number>,
    trafficOverTime: Array.from({ length: 24 }, (_, hour) => ({
      hour,
      count: 0,
    })),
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

    stats.ipStats.requestCounts[ipAddress]++;
    stats.ipStats.bandwidthUsage[ipAddress] += bytes;
    stats.ipStats.lastSeen[ipAddress] = timestamp;
    stats.ipStats.paths[ipAddress].add(path);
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
    stats.requestedUrlCounts[path] = (stats.requestedUrlCounts[path] || 0) + 1;

    const hour = parseHour(timestamp);
    if (hour !== null) {
      stats.trafficOverTime[hour].count++;
    }

    if (attackType) {
      if (stats.attackDistribution[attackType] === undefined) {
        stats.attackDistribution[attackType] = 0;
      }
      stats.attackDistribution[attackType]++;
      stats.requestStats.totalAttackAttempts++;
      stats.ipStats.attackCounts[ipAddress]++;

      stats.recentAttacks.push({
        timestamp,
        ipAddress,
        remoteUser,
        attackType,
        requestPath: path,
        fullPath: parsedLine.fullPath,
        method,
      });
      if (stats.recentAttacks.length > 100) {
        stats.recentAttacks.shift();
      }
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

  return {
    requestStats: {
      ...stats.requestStats,
      uniqueIPs: stats.requestStats.uniqueIPs.size,
    },
    httpMethods: stats.httpMethods,
    statusCodes: stats.statusCodes,
    attackDistribution: stats.attackDistribution,
    trafficOverTime: stats.trafficOverTime,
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
    suspiciousIps,
    recentAttacks: stats.recentAttacks.slice().reverse(),
  };
};
