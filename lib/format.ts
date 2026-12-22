export function formatNumber(value: number): string {
  const numeric = Number.isFinite(value) ? value : 0;
  return numeric.toLocaleString();
}

export function formatPercent(value: number, total: number): string {
  if (!Number.isFinite(value) || !Number.isFinite(total) || total <= 0) {
    return "0%";
  }

  const percent = (value / total) * 100;
  if (percent > 0 && percent < 1) return "<1%";
  if (percent >= 10) return `${Math.round(percent)}%`;
  return `${percent.toFixed(1)}%`;
}

export function formatLogTime(timestamp: string): string {
  if (!timestamp) return "Unknown time";

  const match = timestamp.match(
    /(\d{2})\/([A-Za-z]{3})\/(\d{4}):(\d{2}):(\d{2}):(\d{2})/
  );
  if (!match) return timestamp;

  const [, day, month, year, hour, minute, second] = match;
  return `${day} ${month} ${year}, ${hour}:${minute}:${second}`;
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return "0 B";

  const units = ["B", "KB", "MB", "GB", "TB"];
  const exponent = Math.min(
    Math.floor(Math.log(bytes) / Math.log(1024)),
    units.length - 1
  );
  const value = bytes / Math.pow(1024, exponent);
  return `${value >= 10 || exponent === 0 ? Math.round(value) : value.toFixed(1)} ${units[exponent]}`;
}

export function formatHour(hour: number): string {
  return `${String(hour).padStart(2, "0")}:00`;
}

const SHORT_MONTHS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];

const pad2 = (value: number): string => String(value).padStart(2, "0");

export function formatDateTime(timestampMs: number): string {
  if (!Number.isFinite(timestampMs)) return "Unknown time";
  const date = new Date(timestampMs);
  if (Number.isNaN(date.getTime())) return "Unknown time";
  return `${date.getUTCDate()} ${SHORT_MONTHS[date.getUTCMonth()]} ${date.getUTCFullYear()}, ${pad2(date.getUTCHours())}:${pad2(date.getUTCMinutes())}`;
}

export function formatDateTimeSeconds(timestampMs: number): string {
  if (!Number.isFinite(timestampMs)) return "Unknown time";
  const date = new Date(timestampMs);
  if (Number.isNaN(date.getTime())) return "Unknown time";
  return `${date.getUTCDate()} ${SHORT_MONTHS[date.getUTCMonth()]} ${date.getUTCFullYear()}, ${pad2(date.getUTCHours())}:${pad2(date.getUTCMinutes())}:${pad2(date.getUTCSeconds())}`;
}

export function formatTimelineLabel(
  timestampMs: number,
  bucketMs: number
): string {
  if (!Number.isFinite(timestampMs)) return "";
  const date = new Date(timestampMs);
  if (Number.isNaN(date.getTime())) return "";
  if (bucketMs >= 24 * 60 * 60_000) {
    return `${date.getUTCDate()} ${SHORT_MONTHS[date.getUTCMonth()]}`;
  }
  if (bucketMs >= 60 * 60_000) {
    return `${date.getUTCDate()} ${SHORT_MONTHS[date.getUTCMonth()]} ${pad2(date.getUTCHours())}:00`;
  }
  return `${pad2(date.getUTCHours())}:${pad2(date.getUTCMinutes())}`;
}

export function formatBucketSize(bucketMs: number): string {
  if (!Number.isFinite(bucketMs) || bucketMs <= 0) return "auto";
  if (bucketMs < 60_000) return `${Math.round(bucketMs / 1000)}s`;
  if (bucketMs < 60 * 60_000) return `${Math.round(bucketMs / 60_000)}m`;
  if (bucketMs < 24 * 60 * 60_000) return `${Math.round(bucketMs / (60 * 60_000))}h`;
  return `${Math.round(bucketMs / (24 * 60 * 60_000))}d`;
}

export function formatDuration(ms: number | null | undefined): string {
  if (typeof ms !== "number" || !Number.isFinite(ms)) return "—";
  if (ms < 1) return "<1 ms";
  if (ms < 1000) {
    const rounded = Math.round(ms * 10) / 10;
    return `${rounded} ms`;
  }
  return `${(ms / 1000).toFixed(2)} s`;
}

export function toDatetimeLocalValue(timestampMs: number): string {
  if (!Number.isFinite(timestampMs)) return "";
  const date = new Date(timestampMs);
  if (Number.isNaN(date.getTime())) return "";
  return `${date.getUTCFullYear()}-${pad2(date.getUTCMonth() + 1)}-${pad2(date.getUTCDate())}T${pad2(date.getUTCHours())}:${pad2(date.getUTCMinutes())}`;
}

export function fromDatetimeLocalValue(value: string): number | null {
  const match = value.match(
    /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2}))?$/
  );
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]) - 1;
  const day = Number(match[3]);
  const hour = Number(match[4]);
  const minute = Number(match[5]);
  const second = match[6] ? Number(match[6]) : 0;
  const result = Date.UTC(year, month, day, hour, minute, second);
  return Number.isFinite(result) ? result : null;
}
