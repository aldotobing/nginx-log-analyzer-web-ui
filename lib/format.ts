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
