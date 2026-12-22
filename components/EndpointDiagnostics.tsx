"use client";

import { useMemo } from "react";
import { Gauge } from "lucide-react";
import {
  formatBytes,
  formatDuration,
  formatNumber,
  formatPercent,
} from "@/lib/format";
import type { EndpointStats, RequestTimingStats } from "@/lib/types";

interface EndpointDiagnosticsProps {
  endpoints: Record<string, EndpointStats>;
  requestTiming?: RequestTimingStats | null;
  activeFilter?: string | null;
  onToggle?: (path: string) => void;
  className?: string;
}

const MAX_ROWS = 15;

export function EndpointDiagnostics({
  endpoints,
  requestTiming,
  activeFilter,
  onToggle,
  className = "",
}: EndpointDiagnosticsProps) {
  const { rows, totalEndpoints, errorEndpoints } = useMemo(() => {
    const entries = Object.entries(endpoints).sort(([, a], [, b]) => {
      const errorDelta =
        b.clientErrors + b.serverErrors - (a.clientErrors + a.serverErrors);
      return errorDelta || b.requests - a.requests;
    });
    return {
      rows: entries.slice(0, MAX_ROWS),
      totalEndpoints: entries.length,
      errorEndpoints: entries.filter(
        ([, endpoint]) => endpoint.clientErrors + endpoint.serverErrors > 0
      ).length,
    };
  }, [endpoints]);

  const hasTiming = Boolean(requestTiming && requestTiming.count > 0);

  return (
    <section className={`panel overflow-hidden ${className}`}>
      <div className="panel-header">
        <div className="flex items-start gap-3">
          <div className="icon-tile">
            <Gauge className="h-4 w-4" />
          </div>
          <div>
            <h2 className="text-base font-semibold">Endpoint diagnostics</h2>
            <p className="mt-0.5 text-xs leading-5 app-muted">
              Normalized paths ranked by errors and traffic. Click an endpoint
              to filter the report.
            </p>
          </div>
        </div>
        <div className="hidden flex-wrap items-center justify-end gap-2 sm:flex">
          <span className="pill">{formatNumber(totalEndpoints)} endpoints</span>
          {errorEndpoints > 0 && (
            <span className="pill pill-danger">
              {formatNumber(errorEndpoints)} with errors
            </span>
          )}
        </div>
      </div>

      <div className="panel-body space-y-4">
        {hasTiming && requestTiming ? (
          <div className="grid gap-2 sm:grid-cols-3 lg:grid-cols-5">
            {[
              { label: "Avg latency", value: formatDuration(requestTiming.averageMs) },
              { label: "p50", value: formatDuration(requestTiming.p50Ms) },
              { label: "p95", value: formatDuration(requestTiming.p95Ms) },
              { label: "p99", value: formatDuration(requestTiming.p99Ms) },
              { label: "Max", value: formatDuration(requestTiming.maxMs) },
            ].map((metric) => (
              <div
                key={metric.label}
                className="rounded-lg border border-line bg-subtle px-3 py-2.5"
              >
                <p className="text-[11px] font-medium app-muted">
                  {metric.label}
                </p>
                <p className="mt-1 text-sm font-semibold tabular-nums">
                  {metric.value}
                </p>
              </div>
            ))}
          </div>
        ) : (
          <p className="rounded-lg border border-line bg-subtle px-3 py-2.5 text-xs leading-5 app-muted">
            No request-time fields were found. Latency percentiles appear when
            combined logs include request time suffixes (for example Nginx
            $request_time / $upstream_response_time).
          </p>
        )}

        {hasTiming && requestTiming && (
          <p className="text-xs app-muted">
            Timing coverage: {formatNumber(requestTiming.count)} parsed
            requests with a request-time value.
          </p>
        )}

        {rows.length === 0 ? (
          <p className="py-8 text-center text-sm app-muted">
            No endpoint data available for the current filters.
          </p>
        ) : (
          <div className="custom-scrollbar overflow-x-auto">
            <table className="w-full min-w-[720px] border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-line text-[11px] uppercase tracking-wide app-muted">
                  <th className="px-2 py-2 font-semibold">Endpoint</th>
                  <th className="px-2 py-2 text-right font-semibold">
                    Requests
                  </th>
                  <th className="px-2 py-2 text-right font-semibold">4xx</th>
                  <th className="px-2 py-2 text-right font-semibold">5xx</th>
                  <th className="px-2 py-2 text-right font-semibold">
                    Attacks
                  </th>
                  <th className="px-2 py-2 text-right font-semibold">
                    Avg time
                  </th>
                  <th className="px-2 py-2 text-right font-semibold">p95</th>
                </tr>
              </thead>
              <tbody>
                {rows.map(([path, endpoint]) => {
                  const selected = activeFilter === path;
                  return (
                    <tr
                      key={path}
                      className={`border-b border-line last:border-b-0 ${
                        selected ? "row-selected" : "row-hover"
                      }`}
                    >
                      <td className="max-w-[320px] px-2 py-2">
                        <button
                          type="button"
                          className="block max-w-full truncate text-left font-mono text-[11px] font-medium app-accent hover:underline"
                          title={path}
                          aria-pressed={selected}
                          onClick={() => onToggle?.(path)}
                        >
                          {path}
                        </button>
                      </td>
                      <td className="px-2 py-2 text-right tabular-nums">
                        {formatNumber(endpoint.requests)}
                      </td>
                      <td
                        className={`px-2 py-2 text-right tabular-nums ${
                          endpoint.clientErrors > 0 ? "text-danger" : "app-muted"
                        }`}
                        title={formatPercent(
                          endpoint.clientErrors,
                          endpoint.requests
                        )}
                      >
                        {formatNumber(endpoint.clientErrors)}
                      </td>
                      <td
                        className={`px-2 py-2 text-right tabular-nums ${
                          endpoint.serverErrors > 0 ? "text-danger" : "app-muted"
                        }`}
                        title={formatPercent(
                          endpoint.serverErrors,
                          endpoint.requests
                        )}
                      >
                        {formatNumber(endpoint.serverErrors)}
                      </td>
                      <td
                        className={`px-2 py-2 text-right tabular-nums ${
                          endpoint.attacks > 0 ? "text-danger" : "app-muted"
                        }`}
                      >
                        {formatNumber(endpoint.attacks)}
                      </td>
                      <td className="px-2 py-2 text-right tabular-nums">
                        {formatDuration(endpoint.averageMs)}
                      </td>
                      <td className="px-2 py-2 text-right tabular-nums">
                        {formatDuration(endpoint.p95Ms)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] app-muted">
          <span>
            Numeric, UUID, and hex path segments are normalized to{" "}
            <span className="font-mono">:id</span>.
          </span>
          {totalEndpoints > rows.length && (
            <span>
              Showing {formatNumber(rows.length)} of{" "}
              {formatNumber(totalEndpoints)}
            </span>
          )}
          {rows.some(([, endpoint]) => endpoint.bytes > 0) && (
            <span>
              Total bytes{" "}
              {formatBytes(
                rows.reduce((sum, [, endpoint]) => sum + endpoint.bytes, 0)
              )}
              {errorCountNote(rows)}
            </span>
          )}
        </div>
      </div>
    </section>
  );
}

function errorCountNote(rows: [string, EndpointStats][]): string {
  const totalErrors = rows.reduce(
    (sum, [, endpoint]) =>
      sum + endpoint.clientErrors + endpoint.serverErrors,
    0
  );
  return totalErrors > 0 ? ` · ${formatNumber(totalErrors)} 4xx/5xx` : "";
}

export default EndpointDiagnostics;
