import { aggregateLogData } from "./log-aggregator";
import type {
  Filters,
  LogData,
  ParsedLogLine,
  PeriodComparisonResult,
  PeriodMetrics,
  PeriodWindow,
} from "./types";

function metricsFromData(data: LogData): PeriodMetrics {
  return {
    totalRequests: data.requestStats.totalRequests,
    uniqueIPs: data.requestStats.uniqueIPs,
    totalAttackAttempts: data.requestStats.totalAttackAttempts,
    clientErrors: data.statusCodes["4xx"] ?? 0,
    serverErrors: data.statusCodes["5xx"] ?? 0,
    averageLatencyMs: data.requestTiming?.averageMs ?? null,
    p95LatencyMs: data.requestTiming?.p95Ms ?? null,
  };
}

function buildWindow(
  parsedLines: ParsedLogLine[],
  baseFilters: Filters,
  startMs: number,
  endMs: number
): PeriodWindow {
  const data = aggregateLogData(parsedLines, {
    ...baseFilters,
    from: String(startMs),
    to: String(endMs),
  });
  return {
    startMs,
    endMs,
    metrics: metricsFromData(data),
  };
}

export function comparePeriods(
  parsedLines: ParsedLogLine[],
  filters: Filters,
  timeRange: LogData["timeRange"]
): PeriodComparisonResult {
  if (!timeRange) {
    return {
      current: null,
      previous: null,
      message:
        "No parseable timestamps are available, so period comparison cannot be calculated.",
    };
  }

  const { startMs: rangeStart, endMs: rangeEnd } = timeRange;
  const baseFilters: Filters = { ...filters };
  delete baseFilters.from;
  delete baseFilters.to;

  const parsedFrom = filters.from ? Number(filters.from) : Number.NaN;
  const parsedTo = filters.to ? Number(filters.to) : Number.NaN;
  const hasFrom = Number.isFinite(parsedFrom);
  const hasTo = Number.isFinite(parsedTo);

  if (hasFrom && parsedFrom > rangeEnd) {
    return {
      current: null,
      previous: null,
      message:
        "The selected start time is after the end of the log window, so there is no current period to compare.",
    };
  }
  if (hasTo && parsedTo < rangeStart) {
    return {
      current: null,
      previous: null,
      message:
        "The selected end time is before the start of the log window, so there is no current period to compare.",
    };
  }

  const hasCustomBounds = hasFrom || hasTo;
  let currentStart: number;
  let currentEnd: number;
  let previousStart: number;
  let previousEnd: number;

  if (hasCustomBounds) {
    currentStart = hasFrom
      ? Math.max(rangeStart, Math.min(parsedFrom, rangeEnd))
      : rangeStart;
    currentEnd = hasTo
      ? Math.max(rangeStart, Math.min(parsedTo, rangeEnd))
      : rangeEnd;

    if (currentStart > currentEnd) {
      return {
        current: null,
        previous: null,
        message:
          "The selected time range is inverted. Adjust the from and to filters to compare periods.",
      };
    }

    const duration = currentEnd - currentStart + 1;
    previousEnd = currentStart - 1;
    previousStart = previousEnd - duration + 1;
    if (previousStart < rangeStart) {
      return {
        current: null,
        previous: null,
        message:
          "No earlier equal-length period exists in this log for the selected time range. Shorten the range or clear custom time bounds to compare the two halves of the log.",
      };
    }
  } else {
    const totalMs = rangeEnd - rangeStart + 1;
    if (totalMs < 2) {
      return {
        current: null,
        previous: null,
        message:
          "The log covers only one timestamp, so there is no earlier period to compare.",
      };
    }
    const half = Math.ceil(totalMs / 2);
    previousStart = rangeStart;
    previousEnd = rangeStart + half - 1;
    currentStart = previousEnd + 1;
    currentEnd = rangeEnd;
    if (currentStart > currentEnd) {
      return {
        current: null,
        previous: null,
        message:
          "The log covers too little time to compare two periods.",
      };
    }
  }

  return {
    current: buildWindow(parsedLines, baseFilters, currentStart, currentEnd),
    previous: buildWindow(parsedLines, baseFilters, previousStart, previousEnd),
  };
}
