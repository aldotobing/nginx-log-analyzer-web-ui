"use client";

import { CalendarClock, X } from "lucide-react";
import {
  formatDateTime,
  fromDatetimeLocalValue,
  toDatetimeLocalValue,
} from "@/lib/format";
import type { Filters } from "@/lib/types";

interface TimeRangeControlProps {
  timeRange: { startMs: number; endMs: number } | null;
  filters: Filters;
  onChange: (key: "from" | "to", value: string | undefined) => void;
  className?: string;
}

const QUICK_RANGES: { label: string; durationMs: number | null }[] = [
  { label: "All time", durationMs: null },
  { label: "Last 15m", durationMs: 15 * 60_000 },
  { label: "Last 1h", durationMs: 60 * 60_000 },
  { label: "Last 24h", durationMs: 24 * 60 * 60_000 },
  { label: "Last 7d", durationMs: 7 * 24 * 60 * 60_000 },
];

function quickRangeBounds(
  startMs: number,
  endMs: number,
  durationMs: number
): { from: number; to: number } {
  return {
    from: Math.max(startMs, endMs - durationMs),
    to: endMs,
  };
}

export function TimeRangeControl({
  timeRange,
  filters,
  onChange,
  className = "",
}: TimeRangeControlProps) {
  const fromValue = filters.from ? Number(filters.from) : null;
  const toValue = filters.to ? Number(filters.to) : null;
  const hasTimeFilter =
    Boolean(filters.from) || Boolean(filters.to);

  const activeQuickRange = !timeRange
    ? undefined
    : (QUICK_RANGES.find((range) => {
        if (range.durationMs === null) return false;
        if (fromValue === null || toValue === null) return false;
        const bounds = quickRangeBounds(
          timeRange.startMs,
          timeRange.endMs,
          range.durationMs
        );
        return fromValue === bounds.from && toValue === bounds.to;
      })?.label ??
      (!filters.from && !filters.to ? "All time" : undefined));

  const applyQuickRange = (durationMs: number | null) => {
    if (!timeRange || durationMs === null) {
      onChange("from", undefined);
      onChange("to", undefined);
      return;
    }
    const bounds = quickRangeBounds(
      timeRange.startMs,
      timeRange.endMs,
      durationMs
    );
    onChange("from", String(bounds.from));
    onChange("to", String(bounds.to));
  };

  const minValue = timeRange ? toDatetimeLocalValue(timeRange.startMs) : undefined;
  const maxValue = timeRange ? toDatetimeLocalValue(timeRange.endMs) : undefined;

  return (
    <section className={`panel overflow-hidden ${className}`}>
      <div className="panel-header">
        <div className="flex items-start gap-3">
          <div className="icon-tile">
            <CalendarClock className="h-4 w-4" />
          </div>
          <div>
            <h2 className="text-base font-semibold">Time range</h2>
            <p className="mt-0.5 text-xs leading-5 app-muted">
              Filter every chart and table to a chronological window. Quick
              ranges end at the latest log timestamp.
            </p>
          </div>
        </div>
        {hasTimeFilter && (
          <button
            type="button"
            className="btn btn-sm no-print"
            onClick={() => {
              onChange("from", undefined);
              onChange("to", undefined);
            }}
          >
            <X className="h-3.5 w-3.5" />
            Clear range
          </button>
        )}
      </div>

      <div className="panel-body space-y-4">
        <div className="flex flex-wrap gap-2">
          {QUICK_RANGES.map((range) => (
            <button
              key={range.label}
              type="button"
              className="chip"
              aria-pressed={activeQuickRange === range.label}
              disabled={!timeRange}
              onClick={() => applyQuickRange(range.durationMs)}
            >
              {range.label}
            </button>
          ))}
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <label className="block">
            <span className="text-xs font-semibold app-muted">From</span>
            <input
              type="datetime-local"
              className="input mt-1.5 font-mono text-xs"
              value={fromValue !== null ? toDatetimeLocalValue(fromValue) : ""}
              min={minValue}
              max={maxValue}
              disabled={!timeRange}
              onChange={(event) => {
                const parsed = fromDatetimeLocalValue(event.target.value);
                onChange(
                  "from",
                  parsed === null ? undefined : String(parsed)
                );
              }}
            />
          </label>
          <label className="block">
            <span className="text-xs font-semibold app-muted">To</span>
            <input
              type="datetime-local"
              className="input mt-1.5 font-mono text-xs"
              value={toValue !== null ? toDatetimeLocalValue(toValue) : ""}
              min={minValue}
              max={maxValue}
              disabled={!timeRange}
              onChange={(event) => {
                const parsed = fromDatetimeLocalValue(event.target.value);
                onChange("to", parsed === null ? undefined : String(parsed));
              }}
            />
          </label>
        </div>

        {timeRange ? (
          <p className="text-xs app-muted">
            Log span: {formatDateTime(timeRange.startMs)} →{" "}
            {formatDateTime(timeRange.endMs)} (UTC log clock)
          </p>
        ) : (
          <p className="text-xs app-muted">
            No parseable timestamps were found in this log, so time filtering
            is unavailable.
          </p>
        )}
      </div>
    </section>
  );
}

export default TimeRangeControl;
