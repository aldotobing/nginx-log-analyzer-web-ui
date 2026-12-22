"use client";

import { Eye, type LucideIcon } from "lucide-react";
import { formatNumber, formatPercent } from "@/lib/format";

export type BarListTone = "teal" | "danger" | "warn" | "violet";

export interface BarListItem {
  label: string;
  value: number;
  tone?: BarListTone;
  title?: string;
}

interface BarListProps {
  title: string;
  description?: string;
  icon: LucideIcon;
  items: BarListItem[];
  total?: number;
  selectedValue?: string | null;
  onSelect?: (value: string) => void;
  onInspect?: (value: string) => void;
  mono?: boolean;
  maxItems?: number;
  emptyMessage?: string;
  className?: string;
}

const toneClass: Record<BarListTone, string> = {
  teal: "bar-fill",
  danger: "bar-fill bar-fill-danger",
  warn: "bar-fill bar-fill-warn",
  violet: "bar-fill bar-fill-violet",
};

export function BarList({
  title,
  description,
  icon: Icon,
  items,
  total,
  selectedValue,
  onSelect,
  onInspect,
  mono = false,
  maxItems = 10,
  emptyMessage = "No data available.",
  className = "",
}: BarListProps) {
  const visibleItems = items
    .filter((item) => item.value > 0)
    .sort((a, b) => b.value - a.value)
    .slice(0, maxItems);

  const maxValue = Math.max(...visibleItems.map((item) => item.value), 1);
  const sum = visibleItems.reduce((acc, item) => acc + item.value, 0);
  const denominator = total && total > 0 ? total : sum;

  return (
    <section className={`panel overflow-hidden ${className}`}>
      <div className="panel-header">
        <div className="flex items-start gap-3">
          <div className="icon-tile">
            <Icon className="h-4 w-4" />
          </div>
          <div className="min-w-0">
            <h2 className="text-base font-semibold">{title}</h2>
            {description && (
              <p className="mt-0.5 text-xs leading-5 app-muted">{description}</p>
            )}
          </div>
        </div>
      </div>

      <div className="panel-body">
        {visibleItems.length === 0 ? (
          <p className="py-8 text-center text-sm app-muted">{emptyMessage}</p>
        ) : (
          <ul className="space-y-1">
            {visibleItems.map((item) => {
              const selected = selectedValue === item.label;
              const percent = formatPercent(item.value, denominator);
              const fillWidth = `${Math.max(
                (item.value / maxValue) * 100,
                2
              )}%`;

              const content = (
                <>
                  <div className="flex items-center justify-between gap-3">
                    <span
                      className={`min-w-0 truncate text-xs font-medium ${
                        mono ? "font-mono" : ""
                      } ${selected ? "app-accent" : ""}`}
                      title={item.title ?? item.label}
                    >
                      {item.label}
                    </span>
                    <span className="shrink-0 text-xs tabular-nums">
                      <span className="font-semibold">
                        {formatNumber(item.value)}
                      </span>
                      <span className="ml-1.5 app-muted">{percent}</span>
                    </span>
                  </div>
                  <div className="bar-track mt-1.5">
                    <div
                      className={toneClass[item.tone ?? "teal"]}
                      style={{ width: fillWidth }}
                    />
                  </div>
                </>
              );

              return (
                <li key={item.label}>
                  <div
                    className={`flex items-center gap-1 rounded-md ${
                      selected && !onSelect ? "row-selected" : ""
                    }`}
                  >
                    {onSelect ? (
                      <button
                        type="button"
                        onClick={() => onSelect(item.label)}
                        aria-pressed={selected}
                        className={`row-hover min-w-0 flex-1 rounded-md px-2 py-2 text-left transition-colors ${
                          selected ? "row-selected" : ""
                        }`}
                      >
                        {content}
                      </button>
                    ) : (
                      <div className="min-w-0 flex-1 px-2 py-2">{content}</div>
                    )}
                    {onInspect && (
                      <button
                        type="button"
                        onClick={() => onInspect(item.label)}
                        className="btn btn-sm shrink-0 px-2"
                        aria-label={`Inspect ${item.label}`}
                        title="Inspect client activity"
                      >
                        <Eye className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </section>
  );
}

export default BarList;
