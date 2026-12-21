import React, { useEffect, useMemo, useRef } from "react";
import { motion, useSpring, useTransform } from "framer-motion";
import { Activity, AlertTriangle, Shield, Users } from "lucide-react";

interface RequestStatsData {
  totalRequests: number;
  uniqueIPs: number;
  totalAttackAttempts: number;
  avgRequestsPerHour?: number;
  peakHour?: string;
  securityScore?: number;
  suspiciousIps?: number;
  bandwidthUsage?: number;
}

interface RequestStatsProps {
  data?: RequestStatsData;
  className?: string;
}

export function RequestStats({
  data = {
    totalRequests: 0,
    uniqueIPs: 0,
    totalAttackAttempts: 0,
    avgRequestsPerHour: 0,
    peakHour: "N/A",
    securityScore: 0,
    suspiciousIps: 0,
    bandwidthUsage: 0,
  },
  className = "",
}: RequestStatsProps) {
  const totalRequestsSpring = useRef(
    useSpring(data.totalRequests, { damping: 25, stiffness: 100, mass: 1.2 })
  ).current;
  const uniqueIPsSpring = useRef(
    useSpring(data.uniqueIPs, { damping: 25, stiffness: 100, mass: 1.2 })
  ).current;
  const totalAttackAttemptsSpring = useRef(
    useSpring(data.totalAttackAttempts, { damping: 25, stiffness: 100, mass: 1.2 })
  ).current;
  const suspiciousIpsSpring = useRef(
    useSpring(data.suspiciousIps || 0, { damping: 25, stiffness: 100, mass: 1.2 })
  ).current;

  useEffect(() => {
    totalRequestsSpring.set(data.totalRequests);
    uniqueIPsSpring.set(data.uniqueIPs);
    totalAttackAttemptsSpring.set(data.totalAttackAttempts);
    suspiciousIpsSpring.set(data.suspiciousIps || 0);
  }, [
    data,
    totalRequestsSpring,
    uniqueIPsSpring,
    totalAttackAttemptsSpring,
    suspiciousIpsSpring,
  ]);

  const totalRequestsDisplay = useTransform(totalRequestsSpring, (value) =>
    Math.round(value).toLocaleString()
  );
  const uniqueIPsDisplay = useTransform(uniqueIPsSpring, (value) =>
    Math.round(value).toLocaleString()
  );
  const totalAttackAttemptsDisplay = useTransform(totalAttackAttemptsSpring, (value) =>
    Math.round(value).toLocaleString()
  );
  const suspiciousIpsDisplay = useTransform(suspiciousIpsSpring, (value) =>
    Math.round(value).toLocaleString()
  );

  const metrics = useMemo(() => {
    const attackRate =
      data.totalRequests > 0 ? (data.totalAttackAttempts / data.totalRequests) * 100 : 0;
    const avgRequestsPerIP =
      data.uniqueIPs > 0 ? Math.round(data.totalRequests / data.uniqueIPs) : 0;
    const securityLevel = attackRate < 1 ? "Strong" : attackRate < 5 ? "Watch" : "High risk";
    const securityTone = attackRate < 1 ? "ok" : attackRate < 5 ? "warn" : "danger";

    return {
      attackRate: Math.round(attackRate * 100) / 100,
      avgRequestsPerIP,
      securityLevel,
      securityTone,
      hasData: data.totalRequests > 0,
    };
  }, [data]);

  if (!metrics.hasData) {
    return (
      <motion.div
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        className={`ops-panel p-8 ${className}`}
      >
        <div className="text-center">
          <div className="mx-auto mb-4 grid h-12 w-12 place-items-center rounded-lg border border-[#d8e0de] bg-[#f8faf9] dark:border-[#2b363c] dark:bg-[#11191d]">
            <Activity className="h-6 w-6 text-[#77848b] dark:text-[#87949b]" />
          </div>
          <h3 className="text-base font-semibold text-[#1d252c] dark:text-[#f3f7f5]">
            No request data
          </h3>
          <p className="mt-2 text-sm text-[#68757d] dark:text-[#9eaaaf]">
            Start an analysis to populate request metrics.
          </p>
        </div>
      </motion.div>
    );
  }

  const statCards = [
    {
      title: "Total requests",
      display: totalRequestsDisplay,
      icon: Activity,
      accent: "teal",
      description: "HTTP lines parsed",
    },
    {
      title: "Unique IPs",
      display: uniqueIPsDisplay,
      icon: Users,
      accent: "violet",
      description: `${metrics.avgRequestsPerIP} requests per IP avg`,
    },
    {
      title: "Security events",
      display: totalAttackAttemptsDisplay,
      icon: Shield,
      accent: "red",
      description: `${metrics.attackRate}% of traffic`,
    },
    {
      title: "Suspicious IPs",
      display: suspiciousIpsDisplay,
      icon: AlertTriangle,
      accent: "amber",
      description: "IPs with suspicious activity",
    },
  ];

  const accentClasses = {
    teal: "border-[#b9d7d3] bg-[#eef8f7] text-[#1f595c] dark:border-[#225155] dark:bg-[#132628] dark:text-[#65c5bd]",
    violet: "border-[#d4d1ea] bg-[#f4f3fb] text-[#50468e] dark:border-[#383458] dark:bg-[#181728] dark:text-[#a79cea]",
    red: "border-[#efc6c6] bg-[#fff5f5] text-[#9f3535] dark:border-[#573034] dark:bg-[#241619] dark:text-[#ff9c9c]",
    amber: "border-[#ecd8bb] bg-[#fff8ed] text-[#8d561b] dark:border-[#51402a] dark:bg-[#231c12] dark:text-[#e4ab5c]",
  };

  return (
    <motion.div
      initial="hidden"
      animate="visible"
      variants={{
        hidden: { opacity: 0 },
        visible: { opacity: 1, transition: { staggerChildren: 0.07 } },
      }}
      className={`space-y-4 ${className}`}
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="eyebrow">Overview</p>
          <h3 className="mt-2 text-lg font-semibold text-[#172026] dark:text-[#f6faf8]">
            Executive metrics
          </h3>
        </div>
        <div
          className={`status-pill ${
            metrics.securityTone === "ok"
              ? "status-pill-ok"
              : metrics.securityTone === "warn"
                ? "border-[#ecd8bb] bg-[#fff8ed] text-[#8d561b] dark:border-[#51402a] dark:bg-[#231c12] dark:text-[#e4ab5c]"
                : "border-[#efc6c6] bg-[#fff5f5] text-[#9f3535] dark:border-[#573034] dark:bg-[#241619] dark:text-[#ff9c9c]"
          }`}
        >
          {metrics.securityTone === "danger" ? (
            <AlertTriangle className="h-3.5 w-3.5" />
          ) : (
            <Shield className="h-3.5 w-3.5" />
          )}
          Security: {metrics.securityLevel}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {statCards.map((stat) => {
          const Icon = stat.icon;
          return (
            <motion.div
              key={stat.title}
              variants={{
                hidden: { opacity: 0, y: 12 },
                visible: { opacity: 1, y: 0 },
              }}
              className={`relative overflow-hidden rounded-lg border p-4 shadow-sm ${accentClasses[stat.accent as keyof typeof accentClasses]}`}
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-xs font-semibold uppercase text-current/75">{stat.title}</p>
                  <motion.span className="mt-3 block text-3xl font-semibold leading-none text-current">
                    {stat.display}
                  </motion.span>
                </div>
                <div className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-white/70 dark:bg-white/10">
                  <Icon className="h-4 w-4" />
                </div>
              </div>
              <p className="mt-4 text-xs leading-5 text-current/70">{stat.description}</p>
            </motion.div>
          );
        })}
      </div>
    </motion.div>
  );
}

export default RequestStats;
