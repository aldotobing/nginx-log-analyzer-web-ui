"use client";

import { useCallback, useMemo } from "react";
import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  BarElement,
  Tooltip,
  type ActiveElement,
  type ChartEvent,
  type ChartOptions,
} from "chart.js";
import { Bar } from "react-chartjs-2";
import { ListChecks } from "lucide-react";
import { useIsDark } from "@/hooks/use-is-dark";
import { formatNumber, formatPercent } from "@/lib/format";
import type { StatusCodeCounts } from "@/lib/types";

ChartJS.register(CategoryScale, LinearScale, BarElement, Tooltip);

const STATUS_ORDER = ["1xx", "2xx", "3xx", "4xx", "5xx"];

const STATUS_COLORS: Record<string, { base: string; hover: string }> = {
  "1xx": { base: "#849197", hover: "#68757d" },
  "2xx": { base: "#247a7a", hover: "#1f595c" },
  "3xx": { base: "#b8742a", hover: "#995f1f" },
  "4xx": { base: "#bb4545", hover: "#9f3535" },
  "5xx": { base: "#6b5ead", hover: "#50468e" },
};
const FALLBACK_COLOR = { base: "#68757d", hover: "#4e5c64" };

interface StatusCodesChartProps {
  data: StatusCodeCounts;
  exactCounts?: Record<string, number>;
  className?: string;
  activeFilter?: string | null;
  onToggle?: (status: string) => void;
}

export function StatusCodesChart({
  data,
  exactCounts = {},
  className = "",
  activeFilter,
  onToggle,
}: StatusCodesChartProps) {
  const isDark = useIsDark();

  const { entries, total, exactEntries } = useMemo(() => {
    const extraKeys = Object.keys(data).filter(
      (key) => !STATUS_ORDER.includes(key)
    );
    const keys = [...STATUS_ORDER, ...extraKeys];
    const nonZero = keys
      .map((key) => [key, data[key] ?? 0] as const)
      .filter(([, count]) => count > 0);
    const sum = Object.values(data).reduce((acc, count) => acc + count, 0);
    const exact = Object.entries(exactCounts).sort(
      ([a], [b]) => Number(a) - Number(b) || a.localeCompare(b)
    );
    return { entries: nonZero, total: sum, exactEntries: exact };
  }, [data, exactCounts]);

  const successRate = formatPercent(data["2xx"] ?? 0, total);

  const isClassActive = useCallback(
    (statusClass: string): boolean => {
      if (!activeFilter) return false;
      if (activeFilter === statusClass) return true;
      return (
        /^\d{3}$/.test(activeFilter) && activeFilter.startsWith(statusClass[0])
      );
    },
    [activeFilter]
  );

  const chartData = useMemo(
    () => ({
      labels: entries.map(([key]) => key),
      datasets: [
        {
          label: "Requests",
          data: entries.map(([, count]) => count),
          backgroundColor: entries.map(
            ([key]) =>
              (isClassActive(key)
                ? STATUS_COLORS[key]?.hover
                : STATUS_COLORS[key]?.base) ?? FALLBACK_COLOR.base
          ),
          hoverBackgroundColor: entries.map(
            ([key]) => STATUS_COLORS[key]?.hover ?? FALLBACK_COLOR.hover
          ),
          borderRadius: 6,
          borderSkipped: false,
          barPercentage: 0.55,
          categoryPercentage: 0.72,
        },
      ],
    }),
    [entries, isClassActive]
  );

  const options = useMemo<ChartOptions<"bar">>(
    () => ({
      responsive: true,
      maintainAspectRatio: false,
      animation: { duration: 300 },
      onClick: (
        _event: ChartEvent,
        elements: ActiveElement[],
        chart: ChartJS
      ) => {
        if (!elements.length || !onToggle) return;
        const label = chart.data.labels?.[elements[0].index];
        if (typeof label === "string") onToggle(label);
      },
      onHover: (_event, elements, chart) => {
        chart.canvas.style.cursor = elements.length ? "pointer" : "default";
      },
      plugins: {
        legend: { display: false },
        tooltip: {
          backgroundColor: isDark
            ? "rgba(18, 25, 29, 0.96)"
            : "rgba(255, 255, 255, 0.98)",
          titleColor: isDark ? "#f3f7f5" : "#1d252c",
          bodyColor: isDark ? "#d6dfdc" : "#374151",
          borderColor: isDark
            ? "rgba(255, 255, 255, 0.12)"
            : "rgba(15, 23, 42, 0.10)",
          borderWidth: 1,
          padding: 10,
          displayColors: false,
          callbacks: {
            title: (items) => `Status ${items[0]?.label ?? ""}`,
            label: (context) => {
              const value = context.raw as number;
              return `${formatNumber(value)} requests (${formatPercent(value, total)})`;
            },
          },
        },
      },
      scales: {
        x: {
          grid: { display: false },
          border: { display: false },
          ticks: {
            color: isDark ? "#9eaaaf" : "#66747c",
            font: { size: 11, weight: 600 },
          },
        },
        y: {
          beginAtZero: true,
          grid: {
            color: isDark
              ? "rgba(255, 255, 255, 0.08)"
              : "rgba(15, 23, 42, 0.07)",
          },
          border: { display: false },
          ticks: {
            color: isDark ? "#9eaaaf" : "#66747c",
            precision: 0,
            font: { size: 11 },
            callback: (value) => formatNumber(Number(value)),
          },
        },
      },
    }),
    [isDark, onToggle, total]
  );

  return (
    <section className={`panel overflow-hidden ${className}`}>
      <div className="panel-header">
        <div className="flex items-start gap-3">
          <div className="icon-tile">
            <ListChecks className="h-4 w-4" />
          </div>
          <div>
            <h2 className="text-base font-semibold">Status codes</h2>
            <p className="mt-0.5 text-xs leading-5 app-muted">
              Responses by status class and exact code. Click a bar or label
              to filter.
            </p>
          </div>
        </div>
        {total > 0 && (
          <span className="pill pill-ok">2xx {successRate}</span>
        )}
      </div>

      <div className="panel-body">
        {total === 0 ? (
          <p className="py-12 text-center text-sm app-muted">
            No status code data available.
          </p>
        ) : (
          <>
            <div className="h-52 sm:h-56">
              <Bar data={chartData} options={options} />
            </div>

            <div className="mt-4 flex flex-wrap justify-center gap-2">
              {entries.map(([key, count]) => {
                const colors = STATUS_COLORS[key] ?? FALLBACK_COLOR;
                const selected = isClassActive(key);
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => onToggle?.(key)}
                    aria-pressed={selected}
                    className="chip"
                  >
                    <span
                      className="h-2 w-2 rounded-full"
                      style={{
                        backgroundColor: selected ? colors.hover : colors.base,
                      }}
                    />
                    <span>{key}</span>
                    <span className="opacity-70">
                      {formatNumber(count)} · {formatPercent(count, total)}
                    </span>
                  </button>
                );
              })}
            </div>

            {exactEntries.length > 0 && (
              <div className="mt-4 border-t border-line pt-3">
                <p className="mb-2 text-[11px] font-semibold uppercase tracking-wide app-muted">
                  Exact status codes
                </p>
                <div className="flex flex-wrap justify-center gap-2">
                  {exactEntries.map(([code, count]) => {
                    const statusClass = `${code[0]}xx`;
                    const colors =
                      STATUS_COLORS[statusClass] ?? FALLBACK_COLOR;
                    const selected = activeFilter === code;
                    return (
                      <button
                        key={code}
                        type="button"
                        onClick={() => onToggle?.(code)}
                        aria-pressed={selected}
                        className="chip"
                      >
                        <span
                          className="h-2 w-2 rounded-full"
                          style={{
                            backgroundColor: selected
                              ? colors.hover
                              : colors.base,
                          }}
                        />
                        <span className="font-mono">{code}</span>
                        <span className="opacity-70">
                          {formatNumber(count)} ·{" "}
                          {formatPercent(count, total)}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </section>
  );
}

export default StatusCodesChart;
