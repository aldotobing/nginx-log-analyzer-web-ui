"use client";

import { useMemo, useState } from "react";
import { Check, Copy, Filter, ShieldAlert } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "./ui/dialog";
import { attackPillClass } from "@/lib/attack-styles";
import { copyText } from "@/lib/browser-utils";
import {
  formatBytes,
  formatDateTime,
  formatDuration,
  formatLogTime,
  formatNumber,
} from "@/lib/format";
import {
  classifyUserAgent,
  normalizePath,
  parseTimestampMs,
} from "@/lib/log-utils";
import type { ClientType, ParsedLogLine } from "@/lib/types";

interface IpInspectorDialogProps {
  ip: string | null;
  parsedLines: ParsedLogLine[];
  onOpenChange: (open: boolean) => void;
  onFilterByIp?: (ip: string) => void;
  activeFilter?: string | null;
}

interface ActivityBin {
  count: number;
  attacks: number;
}

interface IndexedLine {
  line: ParsedLogLine;
  index: number;
  ms: number | null;
}

const CLIENT_LABELS: Record<ClientType, string> = {
  browser: "Browser",
  dart: "Dart / Flutter",
  bot: "Bot / crawler",
  tool: "CLI / tool",
  unknown: "Unknown",
};

const CLIENT_PILLS: Record<ClientType, string> = {
  browser: "pill pill-ok",
  dart: "pill pill-violet",
  bot: "pill pill-danger",
  tool: "pill pill-warn",
  unknown: "pill",
};

const ACTIVITY_BINS = 32;
const MAX_RECENT_REQUESTS = 40;

function topEntries(
  counts: Record<string, number>,
  limit: number
): Array<[string, number]> {
  return Object.entries(counts)
    .sort(([, a], [, b]) => b - a)
    .slice(0, limit);
}

export function IpInspectorDialog({
  ip,
  parsedLines,
  onOpenChange,
  onFilterByIp,
  activeFilter,
}: IpInspectorDialogProps) {
  const [copied, setCopied] = useState(false);
  const selectedIp = ip ?? "";

  const lines = useMemo(
    () =>
      selectedIp
        ? parsedLines.filter((line) => line.ipAddress === selectedIp)
        : [],
    [parsedLines, selectedIp]
  );

  const profile = useMemo(() => {
    let attacks = 0;
    let bytes = 0;
    let firstMs: number | null = null;
    let lastMs: number | null = null;
    const statuses: Record<string, number> = {};
    const methods: Record<string, number> = {};
    const attackMix: Record<string, number> = {};
    const paths: Record<string, number> = {};
    const clients: Record<ClientType, number> = {
      browser: 0,
      dart: 0,
      bot: 0,
      tool: 0,
      unknown: 0,
    };
    const agents = new Map<string, { requests: number; type: ClientType }>();
    const indexed: IndexedLine[] = [];
    const bins: ActivityBin[] = Array.from({ length: ACTIVITY_BINS }, () => ({
      count: 0,
      attacks: 0,
    }));

    for (let index = 0; index < lines.length; index++) {
      const line = lines[index];
      if (!line) continue;
      const ms = parseTimestampMs(line.timestamp);
      if (ms !== null) {
        if (firstMs === null || ms < firstMs) firstMs = ms;
        if (lastMs === null || ms > lastMs) lastMs = ms;
      }
      indexed.push({ line, index, ms });

      bytes += parseInt(line.bodyBytesSent, 10) || 0;
      statuses[line.status] = (statuses[line.status] || 0) + 1;
      methods[line.method] = (methods[line.method] || 0) + 1;
      const normalizedPath = normalizePath(line.path || "/");
      paths[normalizedPath] = (paths[normalizedPath] || 0) + 1;

      const userAgent = (line.userAgent || "").trim();
      const clientType = classifyUserAgent(userAgent);
      clients[clientType]++;
      if (userAgent && userAgent !== "-") {
        const existing = agents.get(userAgent);
        if (existing) existing.requests++;
        else agents.set(userAgent, { requests: 1, type: clientType });
      }

      if (line.attackType) {
        attacks++;
        attackMix[line.attackType] = (attackMix[line.attackType] || 0) + 1;
      }
    }

    if (firstMs !== null && lastMs !== null) {
      const span = Math.max(1, lastMs - firstMs + 1);
      for (const entry of indexed) {
        if (entry.ms === null) continue;
        const binIndex =
          firstMs === lastMs
            ? 0
            : Math.min(
                ACTIVITY_BINS - 1,
                Math.max(
                  0,
                  Math.floor(((entry.ms - firstMs) / span) * ACTIVITY_BINS)
                )
              );
        const bin = bins[binIndex];
        if (!bin) continue;
        bin.count++;
        if (entry.line.attackType) bin.attacks++;
      }
    }

    const latest = indexed
      .slice()
      .sort((a, b) => {
        if (a.ms !== null && b.ms !== null && a.ms !== b.ms) {
          return b.ms - a.ms;
        }
        if (a.ms !== null && b.ms === null) return -1;
        if (a.ms === null && b.ms !== null) return 1;
        return b.index - a.index;
      })
      .slice(0, MAX_RECENT_REQUESTS);

    const topAgents = Array.from(agents.entries())
      .map(([userAgent, details]) => ({
        userAgent,
        requests: details.requests,
        type: details.type,
      }))
      .sort((a, b) => b.requests - a.requests)
      .slice(0, 4);

    return {
      total: lines.length,
      attacks,
      bytes,
      uniquePaths: Object.keys(paths).length,
      firstMs,
      lastMs,
      clients,
      bins,
      latest,
      topAgents,
      topPaths: topEntries(paths, 8),
      topAttackTypes: topEntries(attackMix, 5),
      topMethods: topEntries(methods, 5),
      topStatuses: topEntries(statuses, 6),
      hasTimeline: firstMs !== null && lastMs !== null,
    };
  }, [lines]);

  const maxBin = Math.max(1, ...profile.bins.map((bin) => bin.count));
  const maxPathCount = Math.max(
    1,
    ...profile.topPaths.map(([, count]) => count)
  );
  const isFiltered = Boolean(selectedIp) && activeFilter === selectedIp;

  const handleCopy = async () => {
    if (!selectedIp) return;
    const ok = await copyText(selectedIp);
    if (!ok) return;
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1600);
  };

  return (
    <Dialog open={ip !== null} onOpenChange={onOpenChange}>
      <DialogContent side="right">
        <DialogHeader className="shrink-0 space-y-0 border-b border-[var(--app-border)] bg-[var(--app-surface)] p-5 pr-12 text-left">
          <p className="eyebrow">Client inspector</p>
          <DialogTitle className="mt-2 break-all font-mono text-lg">
            {selectedIp || "Client"}
          </DialogTitle>
          <DialogDescription className="mt-1 text-xs leading-5 app-muted">
            {profile.firstMs !== null
              ? `First seen ${formatDateTime(profile.firstMs)} UTC · Latest ${formatDateTime(profile.lastMs ?? profile.firstMs)} UTC`
              : `${formatNumber(profile.total)} parsed request${profile.total === 1 ? "" : "s"} for this client.`}
          </DialogDescription>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            {profile.attacks > 0 ? (
              <span className="pill pill-danger">
                <ShieldAlert className="h-3.5 w-3.5" />
                {formatNumber(profile.attacks)} attack
                {profile.attacks === 1 ? "" : "s"}
              </span>
            ) : (
              <span className="pill pill-ok">No attack signatures</span>
            )}
            <span className="pill">
              {formatNumber(profile.total)} request
              {profile.total === 1 ? "" : "s"}
            </span>
          </div>
          <div className="mt-3 flex flex-wrap gap-2">
            <button
              type="button"
              className="btn btn-sm"
              onClick={handleCopy}
              disabled={!selectedIp}
            >
              {copied ? (
                <Check className="h-3.5 w-3.5" />
              ) : (
                <Copy className="h-3.5 w-3.5" />
              )}
              {copied ? "Copied" : "Copy IP"}
            </button>
            {onFilterByIp && (
              <button
                type="button"
                className={`btn btn-sm ${isFiltered ? "" : "btn-primary"}`}
                onClick={() => selectedIp && onFilterByIp(selectedIp)}
                disabled={isFiltered || !selectedIp}
              >
                <Filter className="h-3.5 w-3.5" />
                {isFiltered ? "Filtered in report" : "Filter report to IP"}
              </button>
            )}
          </div>
        </DialogHeader>

        <div className="custom-scrollbar flex-1 space-y-5 overflow-y-auto p-5">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {[
              { label: "Requests", value: formatNumber(profile.total) },
              { label: "Attack attempts", value: formatNumber(profile.attacks) },
              { label: "Unique paths", value: formatNumber(profile.uniquePaths) },
              { label: "Bandwidth", value: formatBytes(profile.bytes) },
            ].map((metric) => (
              <div key={metric.label} className="detail-stat">
                <p className="text-[11px] font-medium app-muted">
                  {metric.label}
                </p>
                <p className="mt-1 text-lg font-semibold tabular-nums">
                  {metric.value}
                </p>
              </div>
            ))}
          </div>

          <section className="subpanel">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-sm font-semibold">Activity over time</h3>
                <p className="mt-0.5 text-xs app-muted">
                  Request density across the observed window.
                </p>
              </div>
              <span className="pill">{ACTIVITY_BINS} bins</span>
            </div>
            {profile.hasTimeline ? (
              <>
                <div
                  className="mt-4 flex h-24 items-end gap-1"
                  role="img"
                  aria-label="Client request activity over time"
                >
                  {profile.bins.map((bin, index) => (
                    <div
                      key={index}
                      className="flex h-full flex-1 items-end"
                      title={`${formatNumber(bin.count)} request${bin.count === 1 ? "" : "s"}${bin.attacks > 0 ? ` · ${formatNumber(bin.attacks)} attack${bin.attacks === 1 ? "" : "s"}` : ""}`}
                    >
                      <div
                        className={`w-full rounded-t-sm ${
                          bin.attacks > 0
                            ? "bg-[var(--app-danger)]"
                            : "bg-[var(--app-accent)]"
                        } ${bin.count === 0 ? "opacity-20" : ""}`}
                        style={{
                          height:
                            bin.count === 0
                              ? "4px"
                              : `${Math.max(8, (bin.count / maxBin) * 100)}%`,
                        }}
                      />
                    </div>
                  ))}
                </div>
                <div className="mt-2 flex items-center justify-between text-[11px] app-muted">
                  <span>{formatDateTime(profile.firstMs ?? 0)}</span>
                  <span>
                    {formatDateTime(profile.lastMs ?? profile.firstMs ?? 0)}
                  </span>
                </div>
              </>
            ) : (
              <p className="py-6 text-center text-xs app-muted">
                No parseable timestamps for this client.
              </p>
            )}
          </section>

          <div className="grid gap-4 md:grid-cols-2">
            <section className="subpanel">
              <h3 className="text-sm font-semibold">Client signature</h3>
              <p className="mt-0.5 text-xs app-muted">
                Heuristic classification from user-agent strings.
              </p>
              <div className="mt-3 flex flex-wrap gap-1.5">
                {(Object.entries(profile.clients) as [ClientType, number][])
                  .filter(([, count]) => count > 0)
                  .map(([type, count]) => (
                    <span key={type} className={CLIENT_PILLS[type]}>
                      {CLIENT_LABELS[type]} · {formatNumber(count)}
                    </span>
                  ))}
              </div>
              {profile.topAgents.length > 0 ? (
                <ul className="mt-3 space-y-2">
                  {profile.topAgents.map((agent) => (
                    <li
                      key={agent.userAgent}
                      className="rounded-md border border-line bg-[var(--app-surface)] px-2.5 py-2"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <span
                          className="min-w-0 break-all font-mono text-[11px] leading-4 app-muted"
                          title={agent.userAgent}
                        >
                          {agent.userAgent}
                        </span>
                        <span className="shrink-0 text-xs font-semibold tabular-nums">
                          {formatNumber(agent.requests)}
                        </span>
                      </div>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="mt-3 text-xs app-muted">
                  No user-agent strings recorded.
                </p>
              )}
            </section>

            <section className="subpanel">
              <h3 className="text-sm font-semibold">Attack mix</h3>
              <p className="mt-0.5 text-xs app-muted">
                Detected signatures for this IP in the analyzed log.
              </p>
              {profile.topAttackTypes.length > 0 ? (
                <ul className="mt-3 space-y-2">
                  {profile.topAttackTypes.map(([type, count]) => (
                    <li
                      key={type}
                      className="flex items-center justify-between gap-2"
                    >
                      <span className={attackPillClass(type)}>{type}</span>
                      <span className="text-xs font-semibold tabular-nums">
                        {formatNumber(count)}
                      </span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="mt-4 rounded-md border border-dashed border-line px-3 py-4 text-center text-xs app-muted">
                  No attack signatures were triggered by this client.
                </p>
              )}

              <div className="mt-4 grid grid-cols-2 gap-3 border-t border-line pt-3">
                <div>
                  <p className="text-[11px] font-semibold app-muted">Methods</p>
                  <div className="mt-1.5 flex flex-wrap gap-1.5">
                    {profile.topMethods.length > 0 ? (
                      profile.topMethods.map(([method, count]) => (
                        <span key={method} className="pill font-mono">
                          {method} × {formatNumber(count)}
                        </span>
                      ))
                    ) : (
                      <span className="text-xs app-muted">—</span>
                    )}
                  </div>
                </div>
                <div>
                  <p className="text-[11px] font-semibold app-muted">
                    Status codes
                  </p>
                  <div className="mt-1.5 flex flex-wrap gap-1.5">
                    {profile.topStatuses.length > 0 ? (
                      profile.topStatuses.map(([status, count]) => (
                        <span key={status} className="pill font-mono">
                          {status} × {formatNumber(count)}
                        </span>
                      ))
                    ) : (
                      <span className="text-xs app-muted">—</span>
                    )}
                  </div>
                </div>
              </div>
            </section>
          </div>

          <section className="subpanel">
            <h3 className="text-sm font-semibold">Top requested paths</h3>
            {profile.topPaths.length > 0 ? (
              <ul className="mt-3 space-y-2.5">
                {profile.topPaths.map(([path, count]) => (
                  <li key={path}>
                    <div className="flex items-center justify-between gap-3 text-xs">
                      <span
                        className="min-w-0 truncate font-mono"
                        title={path}
                      >
                        {path}
                      </span>
                      <span className="shrink-0 tabular-nums">
                        {formatNumber(count)}
                      </span>
                    </div>
                    <div className="bar-track mt-1.5">
                      <div
                        className="bar-fill"
                        style={{
                          width: `${Math.max(2, (count / maxPathCount) * 100)}%`,
                        }}
                      />
                    </div>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="py-4 text-center text-xs app-muted">
                No path data recorded.
              </p>
            )}
          </section>

          <section className="overflow-hidden rounded-xl border border-line">
            <div className="flex items-center justify-between gap-3 border-b border-line bg-[var(--app-surface-muted)] px-4 py-3">
              <div>
                <h3 className="text-sm font-semibold">Recent requests</h3>
                <p className="mt-0.5 text-xs app-muted">
                  Latest {formatNumber(profile.latest.length)} of{" "}
                  {formatNumber(profile.total)} requests.
                </p>
              </div>
              <span className="pill">{formatNumber(profile.total)} total</span>
            </div>
            {profile.latest.length === 0 ? (
              <p className="px-4 py-8 text-center text-xs app-muted">
                No requests found for this client.
              </p>
            ) : (
              <div className="custom-scrollbar max-h-[360px] overflow-auto">
                <table className="w-full min-w-[620px] text-left text-xs">
                  <thead className="sticky top-0 z-[1] bg-[var(--app-surface)] shadow-[inset_0_-1px_0_var(--app-border)]">
                    <tr className="text-[11px] app-muted">
                      <th className="px-3 py-2.5 font-semibold">Time</th>
                      <th className="px-3 py-2.5 font-semibold">Request</th>
                      <th className="px-3 py-2.5 font-semibold">Status</th>
                      <th className="px-3 py-2.5 font-semibold">Type</th>
                      <th className="px-3 py-2.5 font-semibold">Latency</th>
                    </tr>
                  </thead>
                  <tbody>
                    {profile.latest.map(({ line, index }) => (
                      <tr
                        key={`${line.timestamp}-${index}`}
                        className="border-t border-line align-top"
                      >
                        <td
                          className="whitespace-nowrap px-3 py-2.5 app-muted"
                          title={line.timestamp}
                        >
                          {formatLogTime(line.timestamp)}
                        </td>
                        <td className="px-3 py-2.5">
                          <span className="font-mono font-semibold">
                            {line.method}
                          </span>{" "}
                          <span
                            className="break-all font-mono app-muted"
                            title={line.fullPath || line.path}
                          >
                            {line.fullPath || line.path}
                          </span>
                        </td>
                        <td
                          className={`px-3 py-2.5 font-mono ${
                            line.status.startsWith("5")
                              ? "text-danger"
                              : line.status.startsWith("4")
                                ? "text-warn"
                                : ""
                          }`}
                        >
                          {line.status}
                        </td>
                        <td className="px-3 py-2.5">
                          {line.attackType ? (
                            <span className={attackPillClass(line.attackType)}>
                              {line.attackType}
                            </span>
                          ) : (
                            <span className="app-muted">—</span>
                          )}
                        </td>
                        <td className="whitespace-nowrap px-3 py-2.5 font-mono app-muted">
                          {formatDuration(line.requestTimeMs)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>
      </DialogContent>
    </Dialog>
  );
}

export default IpInspectorDialog;
