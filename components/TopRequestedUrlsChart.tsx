"use client";

import { Link2 } from "lucide-react";
import { BarList } from "./BarList";

interface TopRequestedUrlsChartProps {
  data: Record<string, number>;
  totalRequests?: number;
  className?: string;
  activeFilter?: string | null;
  onToggle?: (path: string) => void;
}

export function TopRequestedUrlsChart({
  data,
  totalRequests,
  className = "",
  activeFilter,
  onToggle,
}: TopRequestedUrlsChartProps) {
  const items = Object.entries(data).map(([path, count]) => ({
    label: path || "/",
    value: count,
  }));

  return (
    <BarList
      title="Top requested URLs"
      description="Most requested normalized paths. Click a path to filter."
      icon={Link2}
      items={items}
      total={totalRequests}
      selectedValue={activeFilter}
      onSelect={onToggle}
      mono
      maxItems={8}
      emptyMessage="No URL data."
      className={className}
    />
  );
}

export default TopRequestedUrlsChart;
