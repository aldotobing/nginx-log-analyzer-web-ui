"use client";

import { FileCheck2, FileWarning } from "lucide-react";
import { formatNumber, formatPercent } from "@/lib/format";
import type { ParseDiagnostics } from "@/lib/types";

interface DataQualityPanelProps {
  diagnostics: ParseDiagnostics;
  className?: string;
}

export function DataQualityPanel({
  diagnostics,
  className = "",
}: DataQualityPanelProps) {
  const parseErrors =
    diagnostics.malformedLines + diagnostics.unsupportedMethodLines;
  const droppedLines = diagnostics.droppedLines ?? 0;
  const hasErrors = parseErrors > 0 || diagnostics.totalLines === 0;

  const metrics = [
    {
      label: "Lines parsed",
      value: formatNumber(diagnostics.parsedLines),
      tone: "text-[var(--app-accent)]",
    },
    {
      label: "Malformed / unsupported",
      value: formatNumber(parseErrors),
      tone: parseErrors > 0 ? "text-danger" : "app-muted",
    },
    {
      label: "Unsupported methods",
      value: formatNumber(diagnostics.unsupportedMethodLines),
      tone:
        diagnostics.unsupportedMethodLines > 0 ? "text-warn" : "app-muted",
    },
    {
      label: "Blank lines ignored",
      value: formatNumber(diagnostics.ignoredBlankLines),
      tone: "app-muted",
    },
    ...(droppedLines > 0
      ? [
          {
            label: "Aged out (live cap)",
            value: formatNumber(droppedLines),
            tone: "text-warn",
          },
        ]
      : []),
  ];

  return (
    <section className={`panel overflow-hidden ${className}`}>
      <div className="panel-header">
        <div className="flex items-start gap-3">
          <div className="icon-tile">
            {hasErrors ? (
              <FileWarning className="h-4 w-4" />
            ) : (
              <FileCheck2 className="h-4 w-4" />
            )}
          </div>
          <div>
            <h2 className="text-base font-semibold">
              Log quality &amp; parser diagnostics
            </h2>
            <p className="mt-0.5 text-xs leading-5 app-muted">
              What was parsed from the input file or stream, and why any lines
              were rejected.
            </p>
          </div>
        </div>
        {parseErrors > 0 ? (
          <span className="pill pill-danger">
            {formatPercent(parseErrors, diagnostics.totalLines)} rejected
          </span>
        ) : droppedLines > 0 ? (
          <span className="pill pill-warn">
            {formatNumber(droppedLines)} aged out
          </span>
        ) : (
          <span className="pill pill-ok">No parse errors</span>
        )}
      </div>

      <div className="panel-body space-y-4">
        <div
          className={`grid gap-3 sm:grid-cols-2 ${
            droppedLines > 0 ? "lg:grid-cols-5" : "lg:grid-cols-4"
          }`}
        >
          {metrics.map((metric) => (
            <div
              key={metric.label}
              className="rounded-lg border border-line bg-subtle px-3 py-2.5"
            >
              <p className="text-[11px] font-medium app-muted">
                {metric.label}
              </p>
              <p
                className={`mt-1 text-lg font-semibold tabular-nums ${metric.tone}`}
              >
                {metric.value}
              </p>
            </div>
          ))}
        </div>

        <p className="text-xs leading-5 app-muted">
          {formatNumber(diagnostics.totalLines)} non-blank input lines were
          checked. Malformed lines and unsupported HTTP methods are skipped
          rather than guessed; blank lines are ignored.
          {droppedLines > 0 &&
            " Older live lines beyond the browser retention cap are counted separately as aged out."}
        </p>

        {diagnostics.sampleInvalidLines.length > 0 && (
          <details className="rounded-lg border border-line bg-subtle">
            <summary className="cursor-pointer px-3 py-2.5 text-xs font-semibold">
              Sample rejected lines (
              {formatNumber(diagnostics.sampleInvalidLines.length)})
            </summary>
            <div className="space-y-2 border-t border-line px-3 py-3">
              {diagnostics.sampleInvalidLines.map((line, index) => (
                <pre
                  key={`${index}-${line}`}
                  className="custom-scrollbar overflow-x-auto whitespace-pre-wrap break-all rounded-md bg-[var(--app-surface)] px-2.5 py-2 font-mono text-[11px] leading-5 app-muted"
                >
                  {line}
                </pre>
              ))}
            </div>
          </details>
        )}
      </div>
    </section>
  );
}

export default DataQualityPanel;
