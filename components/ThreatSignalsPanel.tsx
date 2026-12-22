"use client";

import {
  CheckCircle2,
  Eye,
  Filter,
  ShieldAlert,
} from "lucide-react";
import type {
  FilterKey,
  ThreatSeverity,
  ThreatSignal,
} from "@/lib/types";

interface ThreatSignalsPanelProps {
  signals: ThreatSignal[];
  onFilter?: (key: FilterKey, value: string) => void;
  onInspectIp?: (ip: string) => void;
  className?: string;
}

const SEVERITY_LABELS: Record<ThreatSeverity, string> = {
  high: "High",
  medium: "Medium",
  low: "Low",
};

const SEVERITY_PILLS: Record<ThreatSeverity, string> = {
  high: "pill pill-danger",
  medium: "pill pill-warn",
  low: "pill pill-violet",
};

export function ThreatSignalsPanel({
  signals,
  onFilter,
  onInspectIp,
  className = "",
}: ThreatSignalsPanelProps) {
  return (
    <section className={`panel overflow-hidden ${className}`}>
      <div className="panel-header">
        <div className="flex items-start gap-3">
          <div className="icon-tile">
            <ShieldAlert className="h-4 w-4" />
          </div>
          <div>
            <h2 className="text-base font-semibold">Threat signals</h2>
            <p className="mt-0.5 text-xs leading-5 app-muted">
              Heuristic leads computed from the filtered view. Verify before
              adding blocks to production rules.
            </p>
          </div>
        </div>
        {signals.length > 0 ? (
          <span className="pill pill-warn">
            {signals.length} signal{signals.length === 1 ? "" : "s"}
          </span>
        ) : (
          <span className="pill pill-ok">All clear</span>
        )}
      </div>

      <div className="panel-body">
        {signals.length === 0 ? (
          <div className="flex items-start gap-3 rounded-xl border border-dashed border-line bg-subtle px-4 py-5">
            <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 app-accent" />
            <div>
              <p className="text-sm font-semibold">
                No high-confidence threat patterns in this view.
              </p>
              <p className="mt-1 text-xs leading-5 app-muted">
                Low-volume or novel behavior can still be malicious. Inspect
                suspicious clients and review raw requests when something looks
                unusual.
              </p>
            </div>
          </div>
        ) : (
          <div className="grid gap-3 md:grid-cols-2">
            {signals.map((signal) => {
              const filterKey = signal.filterKey;
              const filterValue = signal.filterValue;
              const inspectIp = signal.inspectIp;
              const canFilter = Boolean(onFilter && filterKey && filterValue);
              const canInspect = Boolean(onInspectIp && inspectIp);
              return (
                <article
                  key={signal.id}
                  className="threat-card"
                  data-severity={signal.severity}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex min-w-0 flex-wrap items-center gap-2">
                      <span className={SEVERITY_PILLS[signal.severity]}>
                        {SEVERITY_LABELS[signal.severity]}
                      </span>
                      <h3 className="text-sm font-semibold leading-5">
                        {signal.title}
                      </h3>
                    </div>
                    <span className="shrink-0 font-mono text-[11px] font-semibold app-muted">
                      {signal.metric}
                    </span>
                  </div>
                  <p className="mt-2 text-xs leading-5 app-muted">
                    {signal.description}
                  </p>
                  {(canFilter || canInspect) && (
                    <div className="mt-3 flex flex-wrap gap-2">
                      {canFilter && onFilter && filterKey && filterValue && (
                        <button
                          type="button"
                          className="btn btn-sm"
                          onClick={() => onFilter(filterKey, filterValue)}
                        >
                          <Filter className="h-3.5 w-3.5" />
                          Filter view
                        </button>
                      )}
                      {canInspect && onInspectIp && inspectIp && (
                        <button
                          type="button"
                          className="btn btn-sm"
                          onClick={() => onInspectIp(inspectIp)}
                          title={`Inspect ${inspectIp}`}
                        >
                          <Eye className="h-3.5 w-3.5" />
                          Inspect top IP
                        </button>
                      )}
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}

export default ThreatSignalsPanel;
