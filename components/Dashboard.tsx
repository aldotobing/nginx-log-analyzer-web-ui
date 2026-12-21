// components/Dashboard.tsx
import React, { useMemo, useState, useCallback, memo } from "react";
import { motion } from "framer-motion";
import { Activity, Filter, XCircle } from "lucide-react";
import { RequestStats } from "./RequestStats";
import { HttpMethodsChart } from "./HttpMethodsChart";
import { StatusCodesChart } from "./StatusCodesChart";
import { AttackDistributionChart } from "./AttackDistributionChart";
import TrafficOverTimeChart from "./TrafficOverTimeChart";

// Memoized version of TrafficOverTimeChart to prevent unnecessary re-renders
const MemoizedTrafficOverTimeChart = memo(TrafficOverTimeChart);
import { RecentAttacksTable } from "./RecentAttacksTable";
import TopIpAddressesChart from "./TopIpAddressChart";
import TopReferringUrlsChart from "./TopReferringUrlsChart";
import TopRequestedUrlsChart from "./TopRequestedUrlsChart";
import TopSuspiciousIpsChart from "./TopSuspiciousIpsChart";
import { aggregateLogData } from "../lib/log-aggregator";
import { LogData } from "./LiveDashboard";

interface DashboardProps {
  stats?: LogData | null;
  parsedLines?: any[];
}

export function Dashboard({ stats: initialLogData = null, parsedLines = [] }: DashboardProps) {
  const [filters, setFilters] = useState<Record<string, any>>({});

  const handleSetFilter = useCallback((key: string, value: any) => {
    setFilters(prev => {
      const newFilters = { ...prev };
      if (value === null || value === undefined) {
        delete newFilters[key];
      } else {
        newFilters[key] = value;
      }
      return newFilters;
    });
  }, []);

  const clearFilters = () => {
    setFilters({});
  };

  const filteredData = useMemo(() => {
    if (Object.keys(filters).length === 0) {
      return initialLogData;
    }

    const filteredLines = parsedLines.filter(line => {
      return Object.entries(filters).every(([key, value]) => {
        if (!value) return true;
        
        if (key === 'status') {
          if (typeof value === 'string' && value.endsWith('xx')) {
            const statusPrefix = value.slice(0, 1);
            return line.status && line.status.toString().startsWith(statusPrefix);
          }
          return line.status && line.status.toString() === value.toString();
        }
        if (key === 'ipAddress') {
          return line.ipAddress === value;
        }
        if (key === 'method') {
          return line.method && line.method.toLowerCase() === value.toLowerCase();
        }
        if (key === 'attackType') {
          return line.attackType === value;
        }
        return line[key] === value;
      });
    });

    // Get the base data (either initial or previous filtered data)
    const baseData = filters.attackType ? initialLogData : {};
    
    // Calculate new aggregated data
    const result = aggregateLogData(filteredLines, filters);
    
    // If we're filtering by attack type, preserve the attack distribution from initial data
    if (filters.attackType && initialLogData?.attackDistribution) {
      return {
        ...result,
        attackDistribution: initialLogData.attackDistribution
      };
    }
    
    return result;
  }, [filters, parsedLines, JSON.stringify(initialLogData)]);

  const {
    requestStats,
    httpMethods,
    statusCodes,
    attackDistribution,
    trafficOverTime,
    recentAttacks,
    topIp,
    topReferrers,
    topRequestedUrls,
    suspiciousIps,
  } = filteredData || {};

  const hasData = useMemo(() => {
      return initialLogData !== null && initialLogData.requestStats && initialLogData.requestStats.totalRequests > 0;
  }, [initialLogData]);


  const allAttackTypes = useMemo(() => [
    "SQL Injection",
    "XSS",
    "Command Injection",
    "Directory Traversal",
    "Brute Force",
  ], []);

  if (!hasData) {
    return (
      <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="flex items-center justify-center min-h-[400px]">
        <div className="text-center">
          <Activity className="h-12 w-12 mx-auto text-gray-400 mb-4" />
          <h3 className="text-lg font-semibold">No Data Available</h3>
          <p className="text-gray-500">Upload a log file to begin analysis.</p>
        </div>
      </motion.div>
    );
  }
  
  const containerVariants = { hidden: { opacity: 0 }, visible: { opacity: 1, transition: { staggerChildren: 0.1 } } };
  const itemVariants = { hidden: { opacity: 0, y: 20 }, visible: { opacity: 1, y: 0 } };

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="eyebrow">Analytics workspace</p>
          <h2 className="mt-2 text-2xl font-semibold text-[#172026] dark:text-[#f6faf8]">
            Request intelligence
          </h2>
          <p className="mt-1 text-sm text-[#68757d] dark:text-[#9eaaaf]">
            Traffic, response health, referrers, and detected security events.
          </p>
        </div>
      </div>

      {Object.keys(filters).length > 0 && (
        <motion.div
          initial={{ opacity: 0, y: -8 }}
          animate={{ opacity: 1, y: 0 }}
          className="ops-panel flex items-center justify-between gap-4 p-3"
        >
          <div className="flex min-w-0 items-center gap-3">
            <div className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-[#e9f2f1] text-[#1f595c] dark:bg-[#162629] dark:text-[#65c5bd]">
              <Filter className="h-4 w-4" />
            </div>
            <div className="flex min-w-0 flex-wrap items-center gap-2">
              <span className="text-sm font-semibold text-[#263238] dark:text-[#e6eeeb]">
                Filters
              </span>
              {Object.entries(filters).map(([key, value]) => (
                <span key={key} className="status-pill">
                  {key}: {value}
                </span>
              ))}
            </div>
          </div>
          <button
            onClick={clearFilters}
            className="grid h-8 w-8 shrink-0 place-items-center rounded-lg text-[#68757d] transition-colors hover:bg-[#eef3f2] hover:text-[#1d252c] dark:text-[#9eaaaf] dark:hover:bg-[#172126] dark:hover:text-[#f3f7f5]"
            aria-label="Clear filters"
          >
            <XCircle className="w-5 h-5" />
          </button>
        </motion.div>
      )}

      <motion.div
        className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-12"
        variants={containerVariants}
        initial="hidden"
        animate="visible"
      >
        <motion.div className="lg:col-span-12" variants={itemVariants}>
          <RequestStats data={requestStats ? {...requestStats, suspiciousIps: suspiciousIps ? Object.keys(suspiciousIps).length : 0, totalAttackAttempts: recentAttacks?.length || 0 } : undefined} />
        </motion.div>
        <motion.div className="lg:col-span-12" variants={itemVariants}>
            <MemoizedTrafficOverTimeChart 
              data={trafficOverTime || []} 
              key={JSON.stringify(filters)} // Force re-render when filters change
              className="analytics-panel"
            />
        </motion.div>
        <motion.div className="md:col-span-1 lg:col-span-6" variants={itemVariants}>
            <HttpMethodsChart className="analytics-panel" data={httpMethods || {}} parsedLines={parsedLines} onFilter={handleSetFilter} activeFilter={filters?.method} />
        </motion.div>
        <motion.div className="md:col-span-1 lg:col-span-6" variants={itemVariants}>
            <StatusCodesChart className="analytics-panel" data={statusCodes || {}} parsedLines={parsedLines} onFilter={handleSetFilter} activeFilter={filters?.status} />
        </motion.div>
        <motion.div className="md:col-span-1 lg:col-span-6" variants={itemVariants}>
            <AttackDistributionChart 
              className="analytics-panel"
              data={attackDistribution || {}} 
              allAttackTypes={allAttackTypes}
              onFilter={handleSetFilter} 
              activeFilter={filters?.attackType} 
            />
        </motion.div>
        <motion.div className="md:col-span-1 lg:col-span-6" variants={itemVariants}>
            <TopIpAddressesChart className="analytics-panel" data={topIp || {}} suspiciousIps={suspiciousIps || {}} onFilter={handleSetFilter} activeFilter={filters?.ipAddress} />
        </motion.div>
        <motion.div className="md:col-span-1 lg:col-span-6" variants={itemVariants}>
            <TopRequestedUrlsChart className="analytics-panel" data={topRequestedUrls || {}} />
        </motion.div>
        <motion.div className="md:col-span-1 lg:col-span-6" variants={itemVariants}>
            <TopReferringUrlsChart className="analytics-panel" data={topReferrers || {}} />
        </motion.div>
        <motion.div className="lg:col-span-12" variants={itemVariants}>
            <TopSuspiciousIpsChart className="analytics-panel" data={suspiciousIps || {}} parsedLines={parsedLines} />
        </motion.div>
        <motion.div className="lg:col-span-12" variants={itemVariants}>
            <RecentAttacksTable className="analytics-panel" data={recentAttacks || []} />
        </motion.div>
      </motion.div>
    </div>
  );
}

export default Dashboard;
