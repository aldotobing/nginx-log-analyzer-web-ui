"use client";

import { MapPin } from "lucide-react";
import { BarList } from "./BarList";
import type { SuspiciousIpInfo } from "@/lib/types";

interface TopIpAddressesChartProps {
  data: Record<string, number>;
  suspiciousIps?: Record<string, SuspiciousIpInfo>;
  totalRequests?: number;
  className?: string;
  activeFilter?: string | null;
  onToggle?: (ip: string) => void;
  onInspect?: (ip: string) => void;
}

export function TopIpAddressesChart({
  data,
  suspiciousIps = {},
  totalRequests,
  className = "",
  activeFilter,
  onToggle,
  onInspect,
}: TopIpAddressesChartProps) {
  const items = Object.entries(data).map(([ip, count]) => {
    const suspicious = Boolean(suspiciousIps[ip]);
    return {
      label: ip,
      value: count,
      tone: suspicious ? ("danger" as const) : ("teal" as const),
      title: suspicious
        ? `${ip} — ${suspiciousIps[ip].attackCount} attack attempt(s)`
        : ip,
    };
  });

  return (
    <BarList
      title="Top IP addresses"
      description="Request volume by client IP. Click to filter or inspect a client."
      icon={MapPin}
      items={items}
      total={totalRequests}
      selectedValue={activeFilter}
      onSelect={onToggle}
      onInspect={onInspect}
      mono
      maxItems={8}
      emptyMessage="No IP address data."
      className={className}
    />
  );
}

export default TopIpAddressesChart;
