"use client";

import { Users } from "lucide-react";
import { formatNumber, formatPercent } from "@/lib/format";
import type { ClientMix, ClientType } from "@/lib/types";

interface ClientInsightsPanelProps {
  data: ClientMix;
  className?: string;
}

const CLIENT_ORDER: ClientType[] = [
  "browser",
  "dart",
  "bot",
  "tool",
  "unknown",
];

const CLIENT_META: Record<
  ClientType,
  { label: string; pill: string; fill: string }
> = {
  browser: {
    label: "Browser",
    pill: "pill pill-ok",
    fill: "bg-[var(--app-accent)]",
  },
  dart: {
    label: "Dart / Flutter",
    pill: "pill pill-violet",
    fill: "bg-[var(--app-violet)]",
  },
  bot: {
    label: "Bot / crawler",
    pill: "pill pill-danger",
    fill: "bg-[var(--app-danger)]",
  },
  tool: {
    label: "CLI / tool",
    pill: "pill pill-warn",
    fill: "bg-[var(--app-warn)]",
  },
  unknown: {
    label: "Unknown",
    pill: "pill",
    fill: "bg-[var(--app-muted)]",
  },
};

export function ClientInsightsPanel({
  data,
  className = "",
}: ClientInsightsPanelProps) {
  const total =
    data.browser + data.dart + data.bot + data.tool + data.unknown;
  const topAgents = Object.entries(data.topAgents).slice(0, 5);
  const segments = CLIENT_ORDER.map((type) => ({
    type,
    count: data[type],
    ...CLIENT_META[type],
  }));

  return (
    <section className={`panel overflow-hidden ${className}`}>
      <div className="panel-header">
        <div className="flex items-start gap-3">
          <div className="icon-tile">
            <Users className="h-4 w-4" />
          </div>
          <div>
            <h2 className="text-base font-semibold">Client mix</h2>
            <p className="mt-0.5 text-xs leading-5 app-muted">
              Declared browser, bot, and CLI-tool traffic classified from
              user-agent strings.
            </p>
          </div>
        </div>
        <span className="pill">{formatNumber(total)} requests</span>
      </div>

      <div className="panel-body">
        {total === 0 ? (
          <p className="py-8 text-center text-sm app-muted">
            No user-agent data in this view.
          </p>
        ) : (
          <>
            <div
              className="flex h-2.5 overflow-hidden rounded-full bg-subtle"
              role="img"
              aria-label="Request share by client type"
            >
              {segments
                .filter((segment) => segment.count > 0)
                .map((segment) => (
                  <div
                    key={segment.type}
                    className={`${segment.fill} h-full`}
                    style={{
                      width: `${(segment.count / total) * 100}%`,
                    }}
                    title={`${segment.label}: ${formatNumber(segment.count)} requests`}
                  />
                ))}
            </div>

            <div className="mt-4 grid grid-cols-2 gap-x-4 gap-y-2 sm:grid-cols-3 lg:grid-cols-5">
              {segments.map((segment) => (
                <div
                  key={segment.type}
                  className={`flex items-center justify-between gap-2 text-xs ${
                    segment.count === 0 ? "opacity-55" : ""
                  }`}
                >
                  <span className="flex min-w-0 items-center gap-2">
                    <span
                      className={`h-2 w-2 shrink-0 rounded-full ${segment.fill}`}
                    />
                    <span className="truncate">{segment.label}</span>
                  </span>
                  <span className="shrink-0 tabular-nums">
                    <span className="font-semibold">
                      {formatNumber(segment.count)}
                    </span>
                    <span className="ml-1.5 app-muted">
                      {formatPercent(segment.count, total)}
                    </span>
                  </span>
                </div>
              ))}
            </div>

            <div className="mt-4 border-t border-line pt-4">
              <h3 className="text-xs font-semibold">Top user agents</h3>
              {topAgents.length > 0 ? (
                <ul className="mt-2 space-y-2">
                  {topAgents.map(([userAgent, details]) => (
                    <li
                      key={userAgent}
                      className="rounded-lg border border-line bg-subtle px-3 py-2"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <span
                          className="min-w-0 truncate font-mono text-[11px] leading-4 app-muted"
                          title={userAgent}
                        >
                          {userAgent}
                        </span>
                        <span className="shrink-0 text-xs font-semibold tabular-nums">
                          {formatNumber(details.requests)}
                        </span>
                      </div>
                      <div className="mt-1.5 flex items-center gap-2">
                        <span className={CLIENT_META[details.type].pill}>
                          {CLIENT_META[details.type].label}
                        </span>
                        <span className="text-[11px] app-muted">
                          {formatPercent(details.requests, total)} of requests
                        </span>
                      </div>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="mt-2 text-xs app-muted">
                  No user-agent strings were recorded.
                </p>
              )}
              <p className="mt-3 text-[11px] leading-4 app-muted">
                Classification is heuristic; bots and tools can spoof browser
                user-agent strings.
              </p>
            </div>
          </>
        )}
      </div>
    </section>
  );
}

export default ClientInsightsPanel;
