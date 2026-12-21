"use client";

import { useMemo } from "react";
import {
  Chart as ChartJS,
  ArcElement,
  Tooltip,
  type ActiveElement,
  type ChartEvent,
  type ChartOptions,
} from "chart.js";
import { Doughnut } from "react-chartjs-2";
import { PieChart } from "lucide-react";
import { useIsDark } from "@/hooks/use-is-dark";
import { formatNumber, formatPercent } from "@/lib/format";

ChartJS.register(ArcElement, Tooltip);

const METHOD_COLORS: Record<string, { base: string; hover: string }> = {
  GET: { base: "#247a7a", hover: "#1f595c" },
  POST: { base: "#4f7b45", hover: "#3f6338" },
  PUT: { base: "#b8742a", hover: "#8d561b" },
  DELETE: { base: "#bb4545", hover: "#9f3535" },
  PATCH: { base: "#6b5ead", hover: "#50468e" },
  OPTIONS: { base: "#68757d", hover: "#4e5c64" },
  HEAD: { base: "#a85e78", hover: "#844760" },
  TRACE: { base: "#9388d4", hover: "#7567bd" },
  CONNECT: { base: "#2f9993", hover: "#247a7a" },
};
const FALLBACK_COLOR = { base: "#68757d", hover: "#4e5c64" };

interface HttpMethodsChartProps {
  data: Record<string, number>;
  className?: string;
  activeFilter?: string | null;
  onToggle?: (method: string) => void;
}

export function HttpMethodsChart({
  data,
  className = "",
  activeFilter,
  onToggle,
}: HttpMethodsChartProps) {
  const isDark = useIsDark();

  const { entries, total } = useMemo(() => {
    const sorted = Object.entries(data)
      .filter(([method]) => method.length <= 20)
      .sort((a, b) => b[1] - a[1]);
    const sum = sorted.reduce((acc, [, count]) => acc + count, 0);
    return { entries: sorted, total: sum };
  }, [data]);

  const chartData = useMemo(
    () => ({
      labels: entries.map(([method]) => method),
      datasets: [
        {
          data: entries.map(([, count]) => count),
          backgroundColor: entries.map(
            ([method]) =>
              (activeFilter === method
                ? METHOD_COLORS[method]?.hover
                : METHOD_COLORS[method]?.base) ?? FALLBACK_COLOR.base
          ),
          hoverBackgroundColor: entries.map(
            ([method]) =>
              METHOD_COLORS[method]?.hover ?? FALLBACK_COLOR.hover
          ),
          borderColor: isDark ? "#12191d" : "#ffffff",
          borderWidth: 3,
          hoverOffset: 6,
        },
      ],
    }),
    [entries, activeFilter, isDark]
  );

  const options = useMemo<ChartOptions<"doughnut">>(
    () => ({
      responsive: true,
      maintainAspectRatio: false,
      cutout: "68%",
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
            title: (items) => `Method ${items[0]?.label ?? ""}`,
            label: (context) => {
              const value = context.raw as number;
              return `${formatNumber(value)} requests (${formatPercent(value, total)})`;
            },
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
            <PieChart className="h-4 w-4" />
          </div>
          <div>
            <h2 className="text-base font-semibold">HTTP methods</h2>
            <p className="mt-0.5 text-xs leading-5 app-muted">
              Request count by method. Click a slice or label to filter.
            </p>
          </div>
        </div>
      </div>

      <div className="panel-body">
        {total === 0 ? (
          <p className="py-12 text-center text-sm app-muted">
            No HTTP method data available.
          </p>
        ) : (
          <>
            <div className="relative mx-auto h-52 max-w-sm sm:h-56">
              <Doughnut data={chartData} options={options} />
              <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
                <span className="text-xl font-semibold tabular-nums">
                  {formatNumber(total)}
                </span>
                <span className="text-xs app-muted">requests</span>
              </div>
            </div>

            <div className="mt-4 flex flex-wrap justify-center gap-2">
              {entries.map(([method, count]) => {
                const colors = METHOD_COLORS[method] ?? FALLBACK_COLOR;
                const selected = activeFilter === method;
                return (
                  <button
                    key={method}
                    type="button"
                    onClick={() => onToggle?.(method)}
                    aria-pressed={selected}
                    className="chip"
                  >
                    <span
                      className="h-2 w-2 rounded-full"
                      style={{
                        backgroundColor: selected ? colors.hover : colors.base,
                      }}
                    />
                    <span>{method}</span>
                    <span className="opacity-70">
                      {formatNumber(count)} · {formatPercent(count, total)}
                    </span>
                  </button>
                );
              })}
            </div>
          </>
        )}
      </div>
    </section>
  );
}

export default HttpMethodsChart;
