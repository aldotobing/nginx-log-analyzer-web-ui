"use client";

import { useMemo } from "react";
import { AlertTriangle, Eye } from "lucide-react";
import { formatLogTime, formatNumber } from "@/lib/format";
import type { SuspiciousIpInfo } from "@/lib/types";

interface TopSuspiciousIpsChartProps {
  data: Record<string, SuspiciousIpInfo>;
  onInspect?: (ip: string) => void;
  className?: string;
}

const MAX_VISIBLE_IPS = 6;

export function TopSuspiciousIpsChart({
  data,
  onInspect,
  className = "",
}: TopSuspiciousIpsChartProps) {
  const sortedIps = useMemo(
    () =>
      Object.entries(data).sort(
        (a, b) => b[1].attackCount - a[1].attackCount
      ),
    [data]
  );

  const visibleIps = sortedIps.slice(0, MAX_VISIBLE_IPS);

  return (
    <section className={`panel overflow-hidden ${className}`}>
      <div className="panel-header">
        <div className="flex items-start gap-3">
          <div className="icon-tile">
            <AlertTriangle className="h-4 w-4" />
          </div>
          <div>
            <h2 className="text-base font-semibold">Suspicious IPs</h2>
            <p className="mt-0.5 text-xs leading-5 app-muted">
              Client IPs with detected attack attempts. Inspect one to review
              its request history, attack mix, and client signature.
            </p>
          </div>
        </div>
      </div>

      <div className="panel-body">
        {visibleIps.length === 0 ? (
          <p className="py-12 text-center text-sm app-muted">
            No suspicious IPs detected.
          </p>
        ) : (
          <>
            <ul className="divide-y divide-[var(--app-border)]">
              {visibleIps.map(([ip, details]) => (
                <li
                  key={ip}
                  className="flex flex-col gap-2 py-3 first:pt-0 last:pb-0 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="break-all font-mono text-sm font-medium">
                        {ip}
                      </span>
                      <span className="pill pill-danger">
                        {formatNumber(details.attackCount)} attack
                        {details.attackCount === 1 ? "" : "s"}
                      </span>
                    </div>
                    <p className="mt-1 text-xs leading-5 app-muted">
                      {formatNumber(details.requestCount)} requests ·{" "}
                      {formatNumber(details.uniquePaths)} paths · last seen{" "}
                      {formatLogTime(details.lastSeen)}
                    </p>
                  </div>
                  <button
                    type="button"
                    className="btn btn-sm shrink-0 self-start sm:self-auto"
                    onClick={() => onInspect?.(ip)}
                    disabled={!onInspect}
                  >
                    <Eye className="h-3.5 w-3.5" />
                    Inspect IP
                  </button>
                </li>
              ))}
            </ul>
            {sortedIps.length > MAX_VISIBLE_IPS && (
              <p className="mt-3 text-xs app-muted">
                Showing top {MAX_VISIBLE_IPS} of {sortedIps.length} suspicious
                IPs.
              </p>
            )}
          </>
        )}
      </div>
    </section>
  );
}

export default TopSuspiciousIpsChart;
