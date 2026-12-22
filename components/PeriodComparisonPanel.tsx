"use client";

import {
  ArrowDown,
  ArrowLeftRight,
  ArrowUp,
  Minus,
} from "lucide-react";
import {
  formatDateTimeSeconds,
  formatDuration,
  formatNumber,
} from "@/lib/format";
import type { PeriodComparisonResult } from "@/lib/types";

interface PeriodComparisonPanelProps {
  result: PeriodComparisonResult;
  className?: string;
}

interface MetricRow {
  label: string;
  current: number | null;
  previous: number | null;
  format: (value: number) => string;
  higherIsWorse: boolean;
}

function formatSignedChange(current: number, previous: number): string {
  if (previous <= 0) return current > 0 ? "New" : "0%";
  const change = ((current - previous) / previous) * 100;
  const rounded =
    Math.abs(change) >= 100
      ? Math.round(Math.abs(change)).toString()
      : Math.abs(change).toFixed(1);
  return `${change > 0 ? "+" : "−"}${rounded}%`;
}

export function PeriodComparisonPanel({
  result,
  className = "",
}: PeriodComparisonPanelProps) {
  const { current, previous, message } = result;

  const rows: MetricRow[] =
    current && previous
      ? [
          {
            label: "Requests",
            current: current.metrics.totalRequests,
            previous: previous.metrics.totalRequests,
            format: formatNumber,
            higherIsWorse: false,
          },
          {
            label: "Attacks",
            current: current.metrics.totalAttackAttempts,
            previous: previous.metrics.totalAttackAttempts,
            format: formatNumber,
            higherIsWorse: true,
          },
          {
            label: "4xx responses",
            current: current.metrics.clientErrors,
            previous: previous.metrics.clientErrors,
            format: formatNumber,
            higherIsWorse: true,
          },
          {
            label: "5xx responses",
            current: current.metrics.serverErrors,
            previous: previous.metrics.serverErrors,
            format: formatNumber,
            higherIsWorse: true,
          },
          {
            label: "Avg latency",
            current: current.metrics.averageLatencyMs,
            previous: previous.metrics.averageLatencyMs,
            format: formatDuration,
            higherIsWorse: true,
          },
          {
            label: "p95 latency",
            current: current.metrics.p95LatencyMs,
            previous: previous.metrics.p95LatencyMs,
            format: formatDuration,
            higherIsWorse: true,
          },
        ]
      : [];

  return (
    <section className={`panel overflow-hidden ${className}`}>
      <div className="panel-header">
        <div className="flex items-start gap-3">
          <div className="icon-tile">
            <ArrowLeftRight className="h-4 w-4" />
          </div>
          <div>
            <h2 className="text-base font-semibold">Period comparison</h2>
            <p className="mt-0.5 text-xs leading-5 app-muted">
              Compare the current window with the preceding equal-length
              window. Non-time filters apply to both periods.
            </p>
          </div>
        </div>
        <span className="pill">Current vs previous</span>
      </div>

      <div className="panel-body space-y-4">
        {!current || !previous ? (
          <p className="rounded-xl border border-dashed border-line bg-subtle px-4 py-6 text-center text-sm app-muted">
            {message ||
              "No earlier equal-length period is available for comparison."}
          </p>
        ) : (
          <>
            <div className="grid gap-2 sm:grid-cols-2">
              <div className="rounded-lg border border-line bg-subtle px-3 py-2.5">
                <p className="text-[11px] font-semibold app-muted">
                  Current period
                </p>
                <p className="mt-1 font-mono text-xs">
                  {formatDateTimeSeconds(current.startMs)} →{" "}
                  {formatDateTimeSeconds(current.endMs)} UTC
                </p>
              </div>
              <div className="rounded-lg border border-line bg-subtle px-3 py-2.5">
                <p className="text-[11px] font-semibold app-muted">
                  Previous period
                </p>
                <p className="mt-1 font-mono text-xs">
                  {formatDateTimeSeconds(previous.startMs)} →{" "}
                  {formatDateTimeSeconds(previous.endMs)} UTC
                </p>
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
              {rows.map((row) => {
                const unavailable =
                  row.current === null || row.previous === null;
                const diff =
                  unavailable || row.current === null || row.previous === null
                    ? 0
                    : row.current - row.previous;
                const direction =
                  unavailable || diff === 0 ? "flat" : diff > 0 ? "up" : "down";
                const pillClass =
                  unavailable || diff === 0
                    ? "pill"
                    : row.higherIsWorse
                      ? diff > 0
                        ? "pill pill-danger"
                        : "pill pill-ok"
                      : "pill";
                const changeText = unavailable
                  ? "No timing"
                  : diff === 0
                    ? "No change"
                    : formatSignedChange(row.current ?? 0, row.previous ?? 0);

                return (
                  <div key={row.label} className="detail-stat">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-[11px] font-medium app-muted">
                        {row.label}
                      </p>
                      <span className={pillClass}>
                        {direction === "up" && (
                          <ArrowUp className="h-3 w-3" />
                        )}
                        {direction === "down" && (
                          <ArrowDown className="h-3 w-3" />
                        )}
                        {direction === "flat" && (
                          <Minus className="h-3 w-3" />
                        )}
                        {changeText}
                      </span>
                    </div>
                    <p className="mt-2 text-xl font-semibold tabular-nums">
                      {row.current === null ? "—" : row.format(row.current)}
                    </p>
                    <p className="mt-1 text-[11px] app-muted">
                      Previous{" "}
                      {row.previous === null ? "—" : row.format(row.previous)}
                    </p>
                  </div>
                );
              })}
            </div>

            <p className="text-[11px] leading-4 app-muted">
              With no custom time bounds, the log window is split into two
              halves. To compare a specific incident window, set a shorter
              From/To range that has earlier data available.
            </p>
          </>
        )}
      </div>
    </section>
  );
}

export default PeriodComparisonPanel;
