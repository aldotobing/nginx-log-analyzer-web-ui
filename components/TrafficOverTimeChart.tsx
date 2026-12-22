"use client";

import { useMemo } from "react";
import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  Tooltip,
  Filler,
  type ChartOptions,
} from "chart.js";
import { Line } from "react-chartjs-2";
import { Activity } from "lucide-react";
import { useIsDark } from "@/hooks/use-is-dark";
import {
  formatBucketSize,
  formatDateTime,
  formatNumber,
  formatTimelineLabel,
} from "@/lib/format";
import type { TimelinePoint } from "@/lib/types";

ChartJS.register(
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  Tooltip,
  Filler
);

interface TrafficOverTimeChartProps {
  data: TimelinePoint[];
  bucketMs?: number;
  className?: string;
}

export default function TrafficOverTimeChart({
  data,
  bucketMs = 0,
  className = "",
}: TrafficOverTimeChartProps) {
  const isDark = useIsDark();

  const { sortedData, total, peak } = useMemo(() => {
    const sorted = [...data].sort((a, b) => a.startMs - b.startMs);
    const sum = sorted.reduce((acc, item) => acc + item.count, 0);
    const peakPoint = sorted.reduce(
      (best, item) => (item.count > best.count ? item : best),
      { startMs: 0, count: 0, clientErrors: 0, serverErrors: 0, attacks: 0 }
    );
    return { sortedData: sorted, total: sum, peak: peakPoint };
  }, [data]);

  const lineColor = isDark ? "#65c5bd" : "#247a7a";
  const fillColor = isDark
    ? "rgba(101, 197, 189, 0.14)"
    : "rgba(36, 122, 122, 0.12)";
  const attackColor = isDark ? "#e07575" : "#b93f3f";
  const gridColor = isDark
    ? "rgba(255, 255, 255, 0.08)"
    : "rgba(15, 23, 42, 0.07)";
  const tickColor = isDark ? "#9eaaaf" : "#66747c";

  const chartData = useMemo(
    () => ({
      labels: sortedData.map((item) =>
        formatTimelineLabel(item.startMs, bucketMs)
      ),
      datasets: [
        {
          label: "Requests",
          data: sortedData.map((item) => item.count),
          borderColor: lineColor,
          backgroundColor: fillColor,
          fill: true,
          tension: 0.32,
          borderWidth: 2,
          pointRadius: 0,
          pointHoverRadius: 4,
          pointHoverBackgroundColor: lineColor,
          pointHoverBorderColor: isDark ? "#12191d" : "#ffffff",
          pointHoverBorderWidth: 2,
        },
        {
          label: "Attacks",
          data: sortedData.map((item) => item.attacks),
          borderColor: attackColor,
          backgroundColor: "transparent",
          fill: false,
          tension: 0.32,
          borderWidth: 1.75,
          borderDash: [4, 3],
          pointRadius: 0,
          pointHoverRadius: 4,
          pointHoverBackgroundColor: attackColor,
          pointHoverBorderColor: isDark ? "#12191d" : "#ffffff",
          pointHoverBorderWidth: 2,
        },
      ],
    }),
    [sortedData, bucketMs, lineColor, fillColor, attackColor, isDark]
  );

  const options = useMemo<ChartOptions<"line">>(
    () => ({
      responsive: true,
      maintainAspectRatio: false,
      animation: { duration: 300 },
      interaction: { mode: "index", intersect: false },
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
          displayColors: true,
          callbacks: {
            title: (items) => {
              const index = items[0]?.dataIndex ?? 0;
              const point = sortedData[index];
              return point ? formatDateTime(point.startMs) : "";
            },
            label: (context) => {
              const value = context.parsed.y ?? 0;
              return `${context.dataset.label ?? "Requests"}: ${formatNumber(value)}`;
            },
            afterBody: (items) => {
              const index = items[0]?.dataIndex ?? 0;
              const point = sortedData[index];
              if (!point) return "";
              return [
                `4xx errors: ${formatNumber(point.clientErrors)}`,
                `5xx errors: ${formatNumber(point.serverErrors)}`,
              ];
            },
          },
        },
      },
      scales: {
        x: {
          grid: { display: false },
          border: { display: false },
          ticks: {
            color: tickColor,
            maxRotation: 0,
            autoSkip: true,
            maxTicksLimit: 10,
            font: { size: 11 },
          },
        },
        y: {
          beginAtZero: true,
          grid: { color: gridColor },
          border: { display: false },
          ticks: {
            color: tickColor,
            precision: 0,
            font: { size: 11 },
            callback: (value) => formatNumber(Number(value)),
          },
        },
      },
    }),
    [isDark, gridColor, tickColor, sortedData]
  );

  return (
    <section className={`panel overflow-hidden ${className}`}>
      <div className="panel-header">
        <div className="flex items-start gap-3">
          <div className="icon-tile">
            <Activity className="h-4 w-4" />
          </div>
          <div>
            <h2 className="text-base font-semibold">Traffic over time</h2>
            <p className="mt-0.5 text-xs leading-5 app-muted">
              Chronological requests and attacks in{" "}
              {formatBucketSize(bucketMs)} buckets (UTC log clock).
            </p>
          </div>
        </div>
        {total > 0 && (
          <div className="hidden items-center gap-2 sm:flex">
            <span className="pill">
              Peak {formatDateTime(peak.startMs)} ·{" "}
              {formatNumber(peak.count)}
            </span>
            <span className="pill">{formatNumber(total)} total</span>
          </div>
        )}
      </div>

      <div className="panel-body">
        {total === 0 ? (
          <p className="py-12 text-center text-sm app-muted">
            No traffic data available.
          </p>
        ) : (
          <>
            <div className="h-64 sm:h-72">
              <Line data={chartData} options={options} />
            </div>
            <div className="mt-3 flex flex-wrap items-center gap-4 text-xs app-muted">
              <span className="flex items-center gap-1.5">
                <span
                  className="h-0.5 w-4 rounded-full"
                  style={{ backgroundColor: lineColor }}
                />
                Requests
              </span>
              <span className="flex items-center gap-1.5">
                <span
                  className="h-0.5 w-4 rounded-full"
                  style={{ backgroundColor: attackColor }}
                />
                Attacks
              </span>
            </div>
          </>
        )}
      </div>
    </section>
  );
}
