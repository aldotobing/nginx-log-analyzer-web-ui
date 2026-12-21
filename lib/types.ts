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

export interface LogData {
  requestStats: {
    totalRequests: number;
    uniqueIPs: number;
    totalAttackAttempts: number;
    parseErrors: number;
  };
  httpMethods: Record<string, number>;
  statusCodes: StatusCodeCounts;
  attackDistribution: Record<string, number>;
  trafficOverTime: { hour: number; count: number }[];
  topIp: Record<string, number>;
  topReferrers: Record<string, number>;
  topRequestedUrls: Record<string, number>;
  suspiciousIps: Record<string, SuspiciousIpInfo>;
  recentAttacks: AttackEvent[];
}

export interface ParsedLogResult {
  stats: LogData;
  parsedLines: ParsedLogLine[];
  sourceLabel?: string;
}

export type FilterKey =
  | "status"
  | "ipAddress"
  | "method"
  | "attackType"
  | "path"
  | "referer";

export type Filters = Partial<Record<FilterKey, string>>;
