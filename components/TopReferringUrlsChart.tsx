"use client";

import { Share2 } from "lucide-react";
import { BarList } from "./BarList";

interface TopReferringUrlsChartProps {
  data: Record<string, number>;
  totalRequests?: number;
  className?: string;
  activeFilter?: string | null;
  onToggle?: (referrer: string) => void;
}

export function TopReferringUrlsChart({
  data,
  totalRequests,
  className = "",
  activeFilter,
  onToggle,
}: TopReferringUrlsChartProps) {
  const items = Object.entries(data).map(([referrer, count]) => ({
    label: referrer,
    value: count,
    tone: "violet" as const,
  }));

  return (
    <BarList
      title="Top referrers"
      description="Sources sending traffic. Click a referrer to filter."
      icon={Share2}
      items={items}
      total={totalRequests}
      selectedValue={activeFilter}
      onSelect={onToggle}
      mono
      maxItems={8}
      emptyMessage="No referrer data in this log."
      className={className}
    />
  );
}

export default TopReferringUrlsChart;
