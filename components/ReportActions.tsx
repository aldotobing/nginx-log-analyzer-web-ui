"use client";

import { useMemo } from "react";
import {
  Download,
  FileJson,
  FileSpreadsheet,
  FileText,
  Printer,
} from "lucide-react";
import {
  formatBytes,
  formatDateTimeSeconds,
  formatDuration,
  formatNumber,
  formatPercent,
} from "@/lib/format";
import { filterParsedLines } from "@/lib/log-aggregator";
import type { Filters, LogData, ParsedLogLine } from "@/lib/types";

interface ReportActionsProps {
  data: LogData;
  parsedLines: ParsedLogLine[];
  filters: Filters;
  sourceLabel?: string;
  className?: string;
}

function csvCell(value: unknown): string {
  let text = value === null || value === undefined ? "" : String(value);
  if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`;
  return `"${text.replace(/"/g, '""')}"`;
}

function markdownCell(value: unknown): string {
  return String(value ?? "")
    .replace(/\|/g, "\\|")
    .replace(/\r?\n/g, " ");
}

function downloadFile(filename: string, content: string, type: string): void {
  const blob = new Blob([content], { type });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function fileStamp(): string {
  const now = new Date();
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}-${pad(now.getHours())}${pad(now.getMinutes())}`;
}

function buildCsv(lines: ParsedLogLine[]): string {
  const headers = [
    "Timestamp",
    "IP address",
    "Method",
    "Path",
    "Query",
    "Status",
    "Bytes",
    "Attack type",
    "Request time (ms)",
    "Upstream time (ms)",
    "Referer",
    "User agent",
    "X-Forwarded-For",
  ];
  const rows = lines.map((line) =>
    [
      line.timestamp,
      line.ipAddress,
      line.method,
      line.path,
      line.query,
      line.status,
      line.bodyBytesSent,
      line.attackType ?? "",
      line.requestTimeMs ?? "",
      line.upstreamResponseTimeMs ?? "",
      line.referer,
      line.userAgent,
      line.xForwardedFor,
    ]
      .map(csvCell)
      .join(",")
  );
  return [headers.map(csvCell).join(","), ...rows].join("\r\n");
}

function buildMarkdown(
  data: LogData,
  filters: Filters,
  sourceLabel: string | undefined,
  lineCount: number
): string {
  const filterEntries = Object.entries(filters).filter(([, value]) => value);
  const filterText =
    filterEntries.length > 0
      ? filterEntries.map(([key, value]) => `${key}=${value}`).join(", ")
      : "None";

  const lines: string[] = [
    "# HTTP Log Analysis Report",
    "",
    `- Generated: ${new Date().toISOString()}`,
    `- Source: ${sourceLabel || "Unknown"}`,
    `- Filters: ${filterText}`,
    `- Exported request lines: ${formatNumber(lineCount)}`,
    "",
    "## Summary",
    "",
    `- Total requests: ${formatNumber(data.requestStats.totalRequests)}`,
    `- Unique IPs: ${formatNumber(data.requestStats.uniqueIPs)}`,
    `- Attack attempts: ${formatNumber(data.requestStats.totalAttackAttempts)} (${formatPercent(data.requestStats.totalAttackAttempts, data.requestStats.totalRequests)})`,
    `- Suspicious IPs: ${formatNumber(Object.keys(data.suspiciousIps).length)}`,
    `- Parse errors: ${formatNumber(data.requestStats.parseErrors)}`,
  ];

  if (data.timeRange) {
    lines.push(
      `- Log time span: ${formatDateTimeSeconds(data.timeRange.startMs)} → ${formatDateTimeSeconds(data.timeRange.endMs)} UTC`
    );
  }
  if (data.requestTiming) {
    lines.push(
      `- Latency (${formatNumber(data.requestTiming.count)} timed requests): avg ${formatDuration(data.requestTiming.averageMs)}, p50 ${formatDuration(data.requestTiming.p50Ms)}, p95 ${formatDuration(data.requestTiming.p95Ms)}, p99 ${formatDuration(data.requestTiming.p99Ms)}, max ${formatDuration(data.requestTiming.maxMs)}`
    );
  }

  lines.push("", "## Status codes", "");
  const statusCounts = Object.entries(data.statusCodeCounts).sort(
    ([a], [b]) => Number(a) - Number(b) || a.localeCompare(b)
  );
  if (statusCounts.length > 0) {
    lines.push("| Code | Requests | Share |", "| --- | ---: | ---: |");
    for (const [code, count] of statusCounts) {
      lines.push(
        `| ${markdownCell(code)} | ${formatNumber(count)} | ${formatPercent(count, data.requestStats.totalRequests)} |`
      );
    }
  } else {
    lines.push("No response statuses were recorded.");
  }

  lines.push("", "## Attack detection", "");
  const attacks = Object.entries(data.attackDistribution).sort(
    ([, a], [, b]) => b - a
  );
  if (attacks.length > 0) {
    lines.push("| Attack type | Requests |", "| --- | ---: |");
    for (const [type, count] of attacks) {
      lines.push(`| ${markdownCell(type)} | ${formatNumber(count)} |`);
    }
  } else {
    lines.push("No attack signatures were detected.");
  }

  lines.push("", "## Top endpoints", "");
  const endpoints = Object.entries(data.endpoints)
    .sort(([, a], [, b]) => b.requests - a.requests)
    .slice(0, 15);
  if (endpoints.length > 0) {
    lines.push(
      "| Endpoint | Requests | 4xx | 5xx | Attacks | Avg time | p95 | Bytes |",
      "| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |"
    );
    for (const [path, endpoint] of endpoints) {
      lines.push(
        `| ${markdownCell(path)} | ${formatNumber(endpoint.requests)} | ${formatNumber(endpoint.clientErrors)} | ${formatNumber(endpoint.serverErrors)} | ${formatNumber(endpoint.attacks)} | ${formatDuration(endpoint.averageMs)} | ${formatDuration(endpoint.p95Ms)} | ${formatBytes(endpoint.bytes)} |`
      );
    }
  } else {
    lines.push("No endpoint data was recorded.");
  }

  lines.push("", "## Data quality", "");
  lines.push(`- Lines parsed: ${formatNumber(data.parseDiagnostics.parsedLines)}`);
  lines.push(
    `- Malformed lines: ${formatNumber(data.parseDiagnostics.malformedLines)}`
  );
  lines.push(
    `- Unsupported methods: ${formatNumber(data.parseDiagnostics.unsupportedMethodLines)}`
  );
  lines.push(
    `- Blank lines ignored: ${formatNumber(data.parseDiagnostics.ignoredBlankLines)}`
  );

  return `${lines.join("\n")}\n`;
}

export function ReportActions({
  data,
  parsedLines,
  filters,
  sourceLabel,
  className = "",
}: ReportActionsProps) {
  const filteredLines = useMemo(
    () => filterParsedLines(parsedLines, filters),
    [parsedLines, filters]
  );

  const exportJson = () => {
    const payload = {
      generatedAt: new Date().toISOString(),
      source: sourceLabel || null,
      filters,
      exportedRequestLines: filteredLines.length,
      summary: data,
    };
    downloadFile(
      `http-log-report-${fileStamp()}.json`,
      JSON.stringify(payload, null, 2),
      "application/json;charset=utf-8"
    );
  };

  const exportCsv = () => {
    downloadFile(
      `http-log-requests-${fileStamp()}.csv`,
      buildCsv(filteredLines),
      "text/csv;charset=utf-8"
    );
  };

  const exportMarkdown = () => {
    downloadFile(
      `http-log-report-${fileStamp()}.md`,
      buildMarkdown(data, filters, sourceLabel, filteredLines.length),
      "text/markdown;charset=utf-8"
    );
  };

  return (
    <section className={`panel no-print overflow-hidden ${className}`}>
      <div className="panel-header">
        <div className="flex items-start gap-3">
          <div className="icon-tile">
            <Download className="h-4 w-4" />
          </div>
          <div>
            <h2 className="text-base font-semibold">Export &amp; print</h2>
            <p className="mt-0.5 text-xs leading-5 app-muted">
              Exports respect the active filters and time range. CSV contains
              the matching request lines; JSON and Markdown contain the report
              summary.
            </p>
          </div>
        </div>
        <span className="hidden pill sm:inline-flex">
          {formatNumber(filteredLines.length)} lines
        </span>
      </div>
      <div className="panel-body flex flex-wrap gap-2">
        <button type="button" className="btn btn-sm" onClick={exportJson}>
          <FileJson className="h-4 w-4" />
          JSON report
        </button>
        <button type="button" className="btn btn-sm" onClick={exportCsv}>
          <FileSpreadsheet className="h-4 w-4" />
          CSV requests
        </button>
        <button type="button" className="btn btn-sm" onClick={exportMarkdown}>
          <FileText className="h-4 w-4" />
          Markdown report
        </button>
        <button
          type="button"
          className="btn btn-sm btn-primary"
          onClick={() => window.print()}
        >
          <Printer className="h-4 w-4" />
          Print / Save PDF
        </button>
      </div>
    </section>
  );
}

export default ReportActions;
