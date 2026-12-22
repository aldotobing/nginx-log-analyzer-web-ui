export interface StatusCodeCounts {
  "1xx": number;
  "2xx": number;
  "3xx": number;
  "4xx": number;
  "5xx": number;
  [key: string]: number;
}

export interface SuspiciousIpInfo {
  attackCount: number;
  requestCount: number;
  lastSeen: string;
  uniquePaths: number;
  uniqueUserAgents: number;
  bandwidthUsage: number;
  methods: Record<string, number>;
  statusCodes: StatusCodeCounts;
}

export interface ParsedLogLine {
  ipAddress: string;
  remoteUser: string;
  timestamp: string;
  method: string;
  path: string;
  query: string;
  fullPath: string;
  status: string;
  bodyBytesSent: string;
  referer: string;
  userAgent: string;
  xForwardedFor: string;
  attackType: string | null;
  requestTimeMs?: number | null;
  upstreamResponseTimeMs?: number | null;
  upstreamStatus?: string | null;
}

export interface AttackEvent {
  timestamp: string;
  ipAddress: string;
  remoteUser?: string;
  attackType: string;
  requestPath: string;
  fullPath?: string;
  method?: string;
}

export interface TimelinePoint {
  startMs: number;
  count: number;
  clientErrors: number;
  serverErrors: number;
  attacks: number;
}

export interface EndpointStats {
  requests: number;
  clientErrors: number;
  serverErrors: number;
  attacks: number;
  bytes: number;
  timingCount: number;
  averageMs: number | null;
  p95Ms: number | null;
  maxMs: number | null;
}

export interface RequestTimingStats {
  count: number;
  averageMs: number;
  p50Ms: number;
  p95Ms: number;
  p99Ms: number;
  maxMs: number;
}

export interface ParseDiagnostics {
  totalLines: number;
  parsedLines: number;
  malformedLines: number;
  unsupportedMethodLines: number;
  ignoredBlankLines: number;
  sampleInvalidLines: string[];
  droppedLines?: number;
}

export type ClientType = "browser" | "dart" | "bot" | "tool" | "unknown";

export interface ClientMix {
  browser: number;
  dart: number;
  bot: number;
  tool: number;
  unknown: number;
  topAgents: Record<string, { requests: number; type: ClientType }>;
}

export type ThreatSeverity = "high" | "medium" | "low";

export interface ThreatSignal {
  id: string;
  severity: ThreatSeverity;
  title: string;
  description: string;
  metric: string;
  filterKey?: FilterKey;
  filterValue?: string;
  inspectIp?: string;
}

export interface PeriodMetrics {
  totalRequests: number;
  uniqueIPs: number;
  totalAttackAttempts: number;
  clientErrors: number;
  serverErrors: number;
  averageLatencyMs: number | null;
  p95LatencyMs: number | null;
}

export interface PeriodWindow {
  startMs: number;
  endMs: number;
  metrics: PeriodMetrics;
}

export interface PeriodComparisonResult {
  current: PeriodWindow | null;
  previous: PeriodWindow | null;
  message?: string;
}

export interface LogData {
  requestStats: {
    totalRequests: number;
    uniqueIPs: number;
    totalAttackAttempts: number;
    parseErrors: number;
  };
  httpMethods: Record<string, number>;
  statusCodes: StatusCodeCounts;
  statusCodeCounts: Record<string, number>;
  attackDistribution: Record<string, number>;
  timeline: TimelinePoint[];
  bucketMs: number;
  timeRange: { startMs: number; endMs: number } | null;
  topIp: Record<string, number>;
  topReferrers: Record<string, number>;
  topRequestedUrls: Record<string, number>;
  endpoints: Record<string, EndpointStats>;
  requestTiming: RequestTimingStats | null;
  suspiciousIps: Record<string, SuspiciousIpInfo>;
  recentAttacks: AttackEvent[];
  parseDiagnostics: ParseDiagnostics;
  clientMix: ClientMix;
  threatSignals: ThreatSignal[];
}

export interface ParsedLogResult {
  stats: LogData;
  parsedLines: ParsedLogLine[];
  sourceLabel?: string;
  sourceType?: "file" | "url";
  byteSize?: number;
}

export type FilterKey =
  | "status"
  | "ipAddress"
  | "method"
  | "attackType"
  | "path"
  | "referer"
  | "from"
  | "to";

export type Filters = Partial<Record<FilterKey, string>>;
