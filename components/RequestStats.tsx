"use client";

import type { LucideIcon } from "lucide-react";
import { Activity, AlertTriangle, Shield, Users } from "lucide-react";
import { formatNumber, formatPercent } from "@/lib/format";

interface RequestStatsProps {
  totalRequests: number;
  uniqueIPs: number;
  totalAttackAttempts: number;
  suspiciousIps: number;
}

interface StatCard {
  label: string;
  value: string;
  description: string;
  icon: LucideIcon;
  iconClass: string;
}

export function RequestStats({
  totalRequests,
  uniqueIPs,
  totalAttackAttempts,
  suspiciousIps,
}: RequestStatsProps) {
  const averagePerIp = uniqueIPs > 0 ? Math.round(totalRequests / uniqueIPs) : 0;

  const cards: StatCard[] = [
    {
      label: "Total requests",
      value: formatNumber(totalRequests),
      description: "HTTP request lines parsed",
      icon: Activity,
      iconClass: "app-accent",
    },
    {
      label: "Unique IPs",
      value: formatNumber(uniqueIPs),
      description: `${formatNumber(averagePerIp)} requests per IP on average`,
      icon: Users,
      iconClass: "text-[var(--app-violet)]",
    },
    {
      label: "Attack attempts",
      value: formatNumber(totalAttackAttempts),
      description: `${formatPercent(totalAttackAttempts, totalRequests)} of requests`,
      icon: Shield,
      iconClass: "text-danger",
    },
    {
      label: "Suspicious IPs",
      value: formatNumber(suspiciousIps),
      description: "IPs with at least one detected attack",
      icon: AlertTriangle,
      iconClass: "text-warn",
    },
  ];

  return (
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      {cards.map((card) => {
        const Icon = card.icon;
        return (
          <div key={card.label} className="stat-card">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-xs font-medium app-muted">{card.label}</p>
                <p className="mt-2 text-2xl font-semibold tabular-nums">
                  {card.value}
                </p>
              </div>
              <div className="grid h-8 w-8 place-items-center rounded-lg bg-subtle">
                <Icon className={`h-4 w-4 ${card.iconClass}`} />
              </div>
            </div>
            <p className="mt-2 text-xs leading-5 app-muted">
              {card.description}
            </p>
          </div>
        );
      })}
    </div>
  );
}

export default RequestStats;
