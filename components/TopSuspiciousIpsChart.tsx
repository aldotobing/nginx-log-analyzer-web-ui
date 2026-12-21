"use client";

import { useMemo, useState } from "react";
import { AlertTriangle } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "./ui/dialog";
import { attackPillClass } from "@/lib/attack-styles";
import { formatLogTime, formatNumber } from "@/lib/format";
import type { ParsedLogLine, SuspiciousIpInfo } from "@/lib/types";

interface TopSuspiciousIpsChartProps {
  data: Record<string, SuspiciousIpInfo>;
  parsedLines: ParsedLogLine[];
  className?: string;
}

const MAX_VISIBLE_IPS = 6;
const MAX_DIALOG_ROWS = 200;

export function TopSuspiciousIpsChart({
  data,
  parsedLines,
  className = "",
}: TopSuspiciousIpsChartProps) {
  const [selectedIp, setSelectedIp] = useState<string | null>(null);

  const sortedIps = useMemo(
    () =>
      Object.entries(data).sort(
        (a, b) => b[1].attackCount - a[1].attackCount
      ),
    [data]
  );

  const attackLogs = useMemo(() => {
    if (!selectedIp) return [];
    return parsedLines
      .filter((line) => line.ipAddress === selectedIp && line.attackType)
      .slice()
      .reverse();
  }, [parsedLines, selectedIp]);

  const visibleIps = sortedIps.slice(0, MAX_VISIBLE_IPS);
  const displayedLogs = attackLogs.slice(0, MAX_DIALOG_ROWS);
  const selectedDetails = selectedIp ? data[selectedIp] : undefined;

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
              Client IPs with detected attack attempts. Open one to inspect its
              attack log.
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
                    onClick={() => setSelectedIp(ip)}
                  >
                    View attacks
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

      <Dialog
        open={selectedIp !== null}
        onOpenChange={(open) => {
          if (!open) setSelectedIp(null);
        }}
      >
        <DialogContent className="max-w-3xl border-line bg-[var(--app-surface)] text-[var(--app-text)]">
          <DialogHeader>
            <DialogTitle className="break-all pr-8 font-mono text-base">
              {selectedIp}
            </DialogTitle>
            <DialogDescription>
              {selectedDetails
                ? `${formatNumber(selectedDetails.attackCount)} detected attack request(s), latest first.`
                : "Detected attack requests, latest first."}
            </DialogDescription>
          </DialogHeader>

          {displayedLogs.length === 0 ? (
            <p className="py-10 text-center text-sm app-muted">
              No attack requests found for this IP.
            </p>
          ) : (
            <div className="custom-scrollbar max-h-[55vh] overflow-auto rounded-md border border-[var(--app-border)]">
              <table className="w-full text-left text-xs">
                <thead className="sticky top-0 bg-subtle">
                  <tr>
                    <th className="px-3 py-2 font-semibold app-muted">Time</th>
                    <th className="px-3 py-2 font-semibold app-muted">
                      Request
                    </th>
                    <th className="px-3 py-2 font-semibold app-muted">
                      Status
                    </th>
                    <th className="px-3 py-2 font-semibold app-muted">Type</th>
                  </tr>
                </thead>
                <tbody>
                  {displayedLogs.map((log, index) => (
                    <tr
                      key={`${log.timestamp}-${log.path}-${index}`}
                      className="border-t border-[var(--app-border)] align-top"
                    >
                      <td
                        className="whitespace-nowrap px-3 py-2 app-muted"
                        title={log.timestamp}
                      >
                        {formatLogTime(log.timestamp)}
                      </td>
                      <td className="px-3 py-2">
                        <span className="font-mono font-semibold">
                          {log.method}
                        </span>{" "}
                        <span
                          className="break-all font-mono app-muted"
                          title={log.fullPath || log.path}
                        >
                          {log.path}
                        </span>
                      </td>
                      <td className="px-3 py-2 font-mono">{log.status}</td>
                      <td className="px-3 py-2">
                        {log.attackType && (
                          <span className={attackPillClass(log.attackType)}>
                            {log.attackType}
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {attackLogs.length > MAX_DIALOG_ROWS && (
            <p className="text-xs app-muted">
              Showing latest {MAX_DIALOG_ROWS} of {attackLogs.length} attack
              requests.
            </p>
          )}
        </DialogContent>
      </Dialog>
    </section>
  );
}

export default TopSuspiciousIpsChart;
