"use client";

import { useMemo, useState } from "react";
import { Check, Copy, Download, Eye, Shield } from "lucide-react";
import { copyText, downloadTextFile, fileStamp } from "@/lib/browser-utils";
import { formatNumber } from "@/lib/format";
import type { SuspiciousIpInfo } from "@/lib/types";

interface SecurityResponsePanelProps {
  suspiciousIps: Record<string, SuspiciousIpInfo>;
  sourceLabel?: string;
  onInspectIp?: (ip: string) => void;
  className?: string;
}

type RuleFormat = "nginx" | "apache" | "cloudflare";

const FORMATS: Array<{
  id: RuleFormat;
  label: string;
  file: string;
  extension: string;
}> = [
  { id: "nginx", label: "Nginx deny", file: "nginx-blocklist", extension: "conf" },
  { id: "apache", label: "Apache Require", file: "apache-blocklist", extension: "conf" },
  {
    id: "cloudflare",
    label: "Cloudflare WAF",
    file: "cloudflare-waf",
    extension: "txt",
  },
];

const MAX_VISIBLE_IPS = 8;

function isValidIpv4(value: string): boolean {
  const parts = value.split(".");
  return (
    parts.length === 4 &&
    parts.every(
      (part) =>
        /^(0|[1-9]\d{0,2})$/.test(part) && Number(part) <= 255
    )
  );
}

function isValidIpv6(value: string): boolean {
  let normalized = value;
  if (normalized.includes(".")) {
    const lastColon = normalized.lastIndexOf(":");
    if (lastColon < 0) return false;
    if (!isValidIpv4(normalized.slice(lastColon + 1))) return false;
    normalized = `${normalized.slice(0, lastColon + 1)}0:0`;
  }
  const halves = normalized.split("::");
  if (halves.length > 2) return false;
  const groups = halves.flatMap((half) => (half ? half.split(":") : []));
  const compressed = halves.length === 2;
  if (compressed ? groups.length > 7 : groups.length !== 8) return false;
  return groups.every((group) => /^[0-9a-fA-F]{1,4}$/.test(group));
}

function isValidClientIp(value: string): boolean {
  const trimmed = value.trim();
  return isValidIpv4(trimmed) || isValidIpv6(trimmed);
}

function sanitizeComment(value: string): string {
  return value.replace(/[\r\n]+/g, " ").trim();
}

function buildRules(
  format: RuleFormat,
  ips: string[],
  sourceLabel?: string
): string {
  const header = [
    "# Suspicious client block rules",
    `# Source: ${sanitizeComment(sourceLabel || "HTTP log report")}`,
    `# Generated: ${new Date().toISOString()}`,
    `# Selected clients: ${ips.length}`,
  ];

  if (ips.length === 0) {
    return `${header.join("\n")}\n# No clients selected.\n`;
  }

  if (format === "nginx") {
    return [
      ...header,
      "# Add inside an http, server, or location block.",
      ...ips.map((ip) => `deny ${ip};`),
      "",
    ].join("\n");
  }

  if (format === "apache") {
    return [
      ...header,
      "# Add inside a Directory, Location, or virtual host block.",
      "<RequireAll>",
      "    Require all granted",
      ...ips.map((ip) => `    Require not ip ${ip}`),
      "</RequireAll>",
      "",
    ].join("\n");
  }

  return [
    ...header,
    "# Cloudflare WAF custom rule expression (action: Block).",
    `(ip.src in {${ips.join(" ")}})`,
    "",
  ].join("\n");
}

export function SecurityResponsePanel({
  suspiciousIps,
  sourceLabel,
  onInspectIp,
  className = "",
}: SecurityResponsePanelProps) {
  const [format, setFormat] = useState<RuleFormat>("nginx");
  const [excluded, setExcluded] = useState<Set<string>>(new Set());
  const [showAll, setShowAll] = useState(false);
  const [copied, setCopied] = useState(false);

  const sortedEntries = useMemo(
    () =>
      Object.entries(suspiciousIps).sort(
        (a, b) => b[1].attackCount - a[1].attackCount
      ),
    [suspiciousIps]
  );
  const validEntries = useMemo(
    () => sortedEntries.filter(([ip]) => isValidClientIp(ip)),
    [sortedEntries]
  );
  const skippedCount = sortedEntries.length - validEntries.length;
  const visibleEntries = showAll
    ? validEntries
    : validEntries.slice(0, MAX_VISIBLE_IPS);

  const selectedIps = useMemo(
    () =>
      validEntries
        .map(([ip]) => ip.trim())
        .filter((ip) => !excluded.has(ip)),
    [validEntries, excluded]
  );
  const rules = useMemo(
    () => buildRules(format, selectedIps, sourceLabel),
    [format, selectedIps, sourceLabel]
  );

  const toggleIp = (ip: string) => {
    setCopied(false);
    setExcluded((prev) => {
      const next = new Set(prev);
      if (next.has(ip)) next.delete(ip);
      else next.add(ip);
      return next;
    });
  };

  const selectAll = () => {
    setCopied(false);
    setExcluded(new Set());
  };

  const clearSelection = () => {
    setCopied(false);
    setExcluded(new Set(validEntries.map(([ip]) => ip.trim())));
  };

  const handleFormat = (nextFormat: RuleFormat) => {
    setFormat(nextFormat);
    setCopied(false);
  };

  const handleCopy = async () => {
    const ok = await copyText(rules);
    if (!ok) return;
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1600);
  };

  const handleDownload = () => {
    const meta = FORMATS.find((item) => item.id === format) ?? FORMATS[0];
    if (!meta) return;
    downloadTextFile(
      `${meta.file}-${fileStamp()}.${meta.extension}`,
      rules,
      "text/plain;charset=utf-8"
    );
  };

  const allSelected =
    validEntries.length > 0 && selectedIps.length === validEntries.length;

  return (
    <section className={`panel overflow-hidden ${className}`}>
      <div className="panel-header">
        <div className="flex items-start gap-3">
          <div className="icon-tile">
            <Shield className="h-4 w-4" />
          </div>
          <div>
            <h2 className="text-base font-semibold">Response rules</h2>
            <p className="mt-0.5 text-xs leading-5 app-muted">
              Turn selected suspicious clients into copy-ready deny rules for
              Nginx, Apache, or Cloudflare WAF. Unchecked clients are treated
              as trusted and omitted from the rules.
            </p>
          </div>
        </div>
        <span className="pill">
          {formatNumber(validEntries.length)} IP
          {validEntries.length === 1 ? "" : "s"}
        </span>
      </div>

      <div className="panel-body space-y-4">
        {validEntries.length === 0 ? (
          <p className="rounded-xl border border-dashed border-line bg-subtle px-4 py-8 text-center text-sm app-muted">
            No suspicious IP addresses are available for rule generation.
          </p>
        ) : (
          <>
            <div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-semibold">Select clients</h3>
                  <p className="mt-0.5 text-xs app-muted">
                    {formatNumber(selectedIps.length)} of{" "}
                    {formatNumber(validEntries.length)} selected. Uncheck a
                    client to treat it as trusted and exclude it from rules;
                    review shared or proxied addresses before blocking.
                  </p>
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    className="btn btn-sm"
                    onClick={selectAll}
                    disabled={allSelected}
                  >
                    Select all
                  </button>
                  <button
                    type="button"
                    className="btn btn-sm"
                    onClick={clearSelection}
                    disabled={selectedIps.length === 0}
                  >
                    Clear
                  </button>
                </div>
              </div>

              {skippedCount > 0 && (
                <p className="mt-2 text-[11px] leading-4 text-warn">
                  {formatNumber(skippedCount)} non-IP value
                  {skippedCount === 1 ? " was" : "s were"} excluded from rule
                  generation for safety.
                </p>
              )}

              <div className="custom-scrollbar mt-3 max-h-[360px] space-y-2 overflow-y-auto pr-1">
                {visibleEntries.map(([ip, details]) => {
                  const trimmedIp = ip.trim();
                  const checked = !excluded.has(trimmedIp);
                  return (
                    <div
                      key={ip}
                      className="flex items-start gap-2 rounded-lg border border-line bg-subtle px-3 py-2.5 transition-colors hover:bg-[var(--app-surface-hover)]"
                    >
                      <label className="flex min-w-0 flex-1 cursor-pointer items-start gap-3">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleIp(trimmedIp)}
                          className="mt-0.5 h-4 w-4 shrink-0 accent-[var(--app-accent)]"
                        />
                        <span className="min-w-0 flex-1">
                          <span className="flex flex-wrap items-center gap-2">
                            <span className="break-all font-mono text-xs font-semibold">
                              {trimmedIp}
                            </span>
                            <span className="pill pill-danger">
                              {formatNumber(details.attackCount)} attack
                              {details.attackCount === 1 ? "" : "s"}
                            </span>
                            {!checked && (
                              <span className="pill pill-ok">
                                Trusted · excluded
                              </span>
                            )}
                          </span>
                          <span className="mt-1 block text-[11px] app-muted">
                            {formatNumber(details.requestCount)} requests ·{" "}
                            {formatNumber(details.uniquePaths)} paths
                          </span>
                        </span>
                      </label>
                      {onInspectIp && (
                        <button
                          type="button"
                          className="btn btn-sm shrink-0 px-2"
                          onClick={() => onInspectIp(trimmedIp)}
                          aria-label={`Inspect ${trimmedIp}`}
                          title="Inspect client activity"
                        >
                          <Eye className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>

              {validEntries.length > MAX_VISIBLE_IPS && (
                <button
                  type="button"
                  className="mt-2 text-xs font-semibold link"
                  onClick={() => setShowAll((prev) => !prev)}
                >
                  {showAll
                    ? "Show top 8 clients"
                    : `Show all ${formatNumber(validEntries.length)} clients`}
                </button>
              )}
            </div>

            <div className="border-t border-line pt-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div
                  className="inline-flex rounded-lg border border-line bg-subtle p-0.5"
                  role="group"
                  aria-label="Rule format"
                >
                  {FORMATS.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      aria-pressed={format === item.id}
                      onClick={() => handleFormat(item.id)}
                      className={`inline-flex h-8 items-center rounded-md px-2.5 text-xs font-semibold transition-colors ${
                        format === item.id
                          ? "bg-[var(--app-surface)] text-[var(--app-text)] shadow-sm"
                          : "app-muted hover:text-[var(--app-text)]"
                      }`}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    className="btn btn-sm btn-primary"
                    onClick={handleCopy}
                    disabled={selectedIps.length === 0}
                  >
                    {copied ? (
                      <Check className="h-3.5 w-3.5" />
                    ) : (
                      <Copy className="h-3.5 w-3.5" />
                    )}
                    {copied ? "Copied" : "Copy rules"}
                  </button>
                  <button
                    type="button"
                    className="btn btn-sm"
                    onClick={handleDownload}
                    disabled={selectedIps.length === 0}
                  >
                    <Download className="h-3.5 w-3.5" />
                    Download
                  </button>
                </div>
              </div>

              {selectedIps.length === 0 && (
                <p className="mt-3 text-xs text-warn">
                  Select at least one client to generate a rule.
                </p>
              )}

              <pre className="custom-scrollbar mt-3 max-h-64 overflow-auto rounded-lg border border-line bg-[var(--app-surface-muted)] p-3 font-mono text-[11px] leading-5">
                <code>{rules}</code>
              </pre>
            </div>
          </>
        )}
      </div>
    </section>
  );
}

export default SecurityResponsePanel;
