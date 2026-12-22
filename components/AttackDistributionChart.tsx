"use client";

import { ShieldAlert } from "lucide-react";
import { BarList } from "./BarList";

const DEFAULT_ATTACK_TYPES = [
  "SQL Injection",
  "XSS",
  "Command Injection",
  "Directory Traversal",
  "Brute Force",
  "Path Scanning",
  "Sensitive Path Probe",
];

interface AttackDistributionChartProps {
  data?: Record<string, number>;
  allAttackTypes?: string[];
  className?: string;
  activeFilter?: string | null;
  onToggle?: (attackType: string) => void;
}

export function AttackDistributionChart({
  data = {},
  allAttackTypes = DEFAULT_ATTACK_TYPES,
  className = "",
  activeFilter,
  onToggle,
}: AttackDistributionChartProps) {
  const baseTypes = allAttackTypes.length
    ? allAttackTypes
    : DEFAULT_ATTACK_TYPES;
  const types = Array.from(new Set([...baseTypes, ...Object.keys(data)]));
  const items = types.map((type) => ({
    label: type,
    value: data[type] ?? 0,
    tone: "danger" as const,
  }));
  const total = Object.values(data).reduce((acc, count) => acc + count, 0);

  return (
    <BarList
      title="Attack detection"
      description="Matched attack signatures by type. Click a type to filter."
      icon={ShieldAlert}
      items={items}
      total={total}
      selectedValue={activeFilter}
      onSelect={onToggle}
      emptyMessage="No attack signatures detected in this log."
      className={className}
    />
  );
}

export default AttackDistributionChart;
