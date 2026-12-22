"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Filter, X } from "lucide-react";
import { RequestStats } from "./RequestStats";
import { HttpMethodsChart } from "./HttpMethodsChart";
import { StatusCodesChart } from "./StatusCodesChart";
import { AttackDistributionChart } from "./AttackDistributionChart";
import TrafficOverTimeChart from "./TrafficOverTimeChart";
import { RecentAttacksTable } from "./RecentAttacksTable";
import TopIpAddressesChart from "./TopIpAddressChart";
import TopReferringUrlsChart from "./TopReferringUrlsChart";
import TopRequestedUrlsChart from "./TopRequestedUrlsChart";
import TopSuspiciousIpsChart from "./TopSuspiciousIpsChart";
import { TimeRangeControl } from "./TimeRangeControl";
import { EndpointDiagnostics } from "./EndpointDiagnostics";
import { DataQualityPanel } from "./DataQualityPanel";
import { ReportActions } from "./ReportActions";
import { ReportNav } from "./ReportNav";
import { ThreatSignalsPanel } from "./ThreatSignalsPanel";
import { ClientInsightsPanel } from "./ClientInsightsPanel";
import { SecurityResponsePanel } from "./SecurityResponsePanel";
import { IpInspectorDialog } from "./IpInspectorDialog";
import { PeriodComparisonPanel } from "./PeriodComparisonPanel";
import { aggregateLogData } from "@/lib/log-aggregator";
import { comparePeriods } from "@/lib/period-comparison";
import { readFiltersFromUrl, writeFiltersToUrl } from "@/lib/url-state";
import { formatDateTime } from "@/lib/format";
import type {
  FilterKey,
  Filters,
  LogData,
  ParsedLogLine,
  StatusCodeCounts,
} from "@/lib/types";

interface DashboardProps {
  stats: LogData | null;
  parsedLines: ParsedLogLine[];
  sourceLabel?: string;
}

const ATTACK_TYPES = [
  "SQL Injection",
  "XSS",
  "Command Injection",
  "Directory Traversal",
  "Brute Force",
  "Path Scanning",
  "Sensitive Path Probe",
];

const EMPTY_STATUS_CODES: StatusCodeCounts = {
  "1xx": 0,
  "2xx": 0,
  "3xx": 0,
  "4xx": 0,
  "5xx": 0,
};

const FILTER_LABELS: Record<FilterKey, string> = {
  status: "Status",
  ipAddress: "IP",
  method: "Method",
  attackType: "Attack type",
  path: "Path",
  referer: "Referrer",
  from: "From",
  to: "To",
};

const SECTIONS = [
  { id: "overview", label: "Overview" },
  { id: "security", label: "Security" },
  { id: "requests", label: "Requests" },
  { id: "diagnostics", label: "Data quality" },
  { id: "sources", label: "Sources" },
];

function SectionHeading({
  title,
  description,
}: {
  title: string;
  description: string;
}) {
  return (
    <div>
      <h2 className="text-base font-semibold">{title}</h2>
      <p className="mt-0.5 text-xs leading-5 app-muted">{description}</p>
    </div>
  );
}

function formatFilterValue(key: FilterKey, value: string): string {
  if (key === "from" || key === "to") {
    const timestampMs = Number(value);
    if (Number.isFinite(timestampMs)) {
      return formatDateTime(timestampMs);
    }
  }
  return value;
}

export function Dashboard({
  stats: initialLogData,
  parsedLines,
  sourceLabel,
}: DashboardProps) {
  const [filters, setFilters] = useState<Filters>(() =>
    readFiltersFromUrl()
  );
  const [selectedIp, setSelectedIp] = useState<string | null>(null);

  useEffect(() => {
    writeFiltersToUrl(filters);
  }, [filters]);

  const handleInspectIp = useCallback((ip: string) => {
    setSelectedIp(ip);
  }, []);

  const toggleFilter = useCallback((key: FilterKey, value: string) => {
    setFilters((prev) => {
      if (prev[key] === value) {
        const next = { ...prev };
        delete next[key];
        return next;
      }
      return { ...prev, [key]: value };
    });
  }, []);

  const setFilterValue = useCallback(
    (key: FilterKey, value: string | undefined) => {
      setFilters((prev) => {
        const next = { ...prev };
        if (value === undefined || value === "") {
          delete next[key];
        } else {
          next[key] = value;
        }
        return next;
      });
    },
    []
  );

  const removeFilter = useCallback((key: FilterKey) => {
    setFilters((prev) => {
      const next = { ...prev };
      delete next[key];
      return next;
    });
  }, []);

  const clearFilters = useCallback(() => setFilters({}), []);

  const activeFilterEntries = Object.entries(filters) as [
    FilterKey,
    string
  ][];
  const hasActiveFilters = activeFilterEntries.length > 0;

  const filteredData = useMemo(() => {
    if (!initialLogData) return null;
    if (!hasActiveFilters) return initialLogData;

    return aggregateLogData(
      parsedLines,
      filters,
      initialLogData.parseDiagnostics
    );
  }, [filters, hasActiveFilters, parsedLines, initialLogData]);

  const periodComparison = useMemo(
    () => comparePeriods(parsedLines, filters, initialLogData?.timeRange ?? null),
    [parsedLines, filters, initialLogData?.timeRange]
  );

  if (!initialLogData || !filteredData) {
    return (
      <div className="panel flex min-h-[240px] items-center justify-center p-6">
        <p className="text-sm app-muted">
          No request data is available for this log.
        </p>
      </div>
    );
  }

  const { requestStats } = filteredData;
  const httpMethods = filteredData.httpMethods ?? {};
  const statusCodes = filteredData.statusCodes ?? EMPTY_STATUS_CODES;
  const statusCodeCounts = filteredData.statusCodeCounts ?? {};
  const attackDistribution = filteredData.attackDistribution ?? {};
  const timeline = filteredData.timeline ?? [];
  const bucketMs = filteredData.bucketMs ?? 0;
  const endpoints = filteredData.endpoints ?? {};
  const recentAttacks = filteredData.recentAttacks ?? [];
  const topIp = filteredData.topIp ?? {};
  const topReferrers = filteredData.topReferrers ?? {};
  const topRequestedUrls = filteredData.topRequestedUrls ?? {};
  const suspiciousIps = filteredData.suspiciousIps ?? {};
  const suspiciousIpCount = Object.keys(suspiciousIps).length;
  const parseDiagnostics =
    filteredData.parseDiagnostics ?? initialLogData.parseDiagnostics;
  const threatSignals = filteredData.threatSignals ?? [];
  const clientMix = filteredData.clientMix ?? {
    browser: 0,
    dart: 0,
    bot: 0,
    tool: 0,
    unknown: 0,
    topAgents: {},
  };

  return (
    <div className="space-y-6">
      <ReportNav
        sections={SECTIONS}
        hasActiveFilters={hasActiveFilters}
        onClearFilters={clearFilters}
      />

      {hasActiveFilters && (
        <div className="panel flex flex-wrap items-center gap-2 px-3 py-2.5">
          <span className="flex items-center gap-1.5 pl-1 text-xs font-semibold app-muted">
            <Filter className="h-3.5 w-3.5" />
            Filters
          </span>
          {activeFilterEntries.map(([key, value]) => {
            const displayValue = formatFilterValue(key, value);
            return (
              <button
                key={key}
                type="button"
                className="chip chip-active max-w-full"
                onClick={() => removeFilter(key)}
                aria-label={`Remove ${FILTER_LABELS[key]} filter ${displayValue}`}
              >
                <span className="app-muted">{FILTER_LABELS[key]}:</span>
                <span
                  className="max-w-[220px] truncate font-mono"
                  title={value}
                >
                  {displayValue}
                </span>
                <X className="h-3 w-3 shrink-0" />
              </button>
            );
          })}
        </div>
      )}

      <ReportActions
        data={filteredData}
        parsedLines={parsedLines}
        filters={filters}
        sourceLabel={sourceLabel}
      />

      {hasActiveFilters && requestStats.totalRequests === 0 && (
        <div className="panel px-4 py-3 text-sm app-muted">
          No requests match the current filters. Remove a filter to see more
          data.
        </div>
      )}

      <section id="overview" className="scroll-mt-header space-y-4">
        <SectionHeading
          title="Overview"
          description="Request volume, clients, and detected attacks."
        />
        <RequestStats
          totalRequests={requestStats.totalRequests}
          uniqueIPs={requestStats.uniqueIPs}
          totalAttackAttempts={requestStats.totalAttackAttempts}
          suspiciousIps={suspiciousIpCount}
        />
        <TimeRangeControl
          timeRange={initialLogData.timeRange}
          filters={filters}
          onChange={setFilterValue}
        />
        <ThreatSignalsPanel
          signals={threatSignals}
          onFilter={setFilterValue}
          onInspectIp={handleInspectIp}
        />
        <TrafficOverTimeChart data={timeline} bucketMs={bucketMs} />
        <PeriodComparisonPanel result={periodComparison} />
      </section>

      <section id="security" className="scroll-mt-header space-y-4">
        <SectionHeading
          title="Security"
          description="Attack signatures, suspicious IPs, recent events, and response rules."
        />
        <div className="grid gap-4 lg:grid-cols-2">
          <AttackDistributionChart
            data={attackDistribution}
            allAttackTypes={ATTACK_TYPES}
            activeFilter={filters.attackType}
            onToggle={(type) => toggleFilter("attackType", type)}
          />
          <TopSuspiciousIpsChart
            data={suspiciousIps}
            onInspect={handleInspectIp}
          />
        </div>
        <RecentAttacksTable
          data={recentAttacks}
          onInspectIp={handleInspectIp}
        />
        <SecurityResponsePanel
          suspiciousIps={suspiciousIps}
          sourceLabel={sourceLabel}
          onInspectIp={handleInspectIp}
        />
      </section>

      <section id="requests" className="scroll-mt-header space-y-4">
        <SectionHeading
          title="Requests"
          description="HTTP methods, exact response statuses, and per-endpoint errors and latency."
        />
        <div className="grid gap-4 lg:grid-cols-2">
          <HttpMethodsChart
            data={httpMethods}
            activeFilter={filters.method}
            onToggle={(method) => toggleFilter("method", method)}
          />
          <StatusCodesChart
            data={statusCodes}
            exactCounts={statusCodeCounts}
            activeFilter={filters.status}
            onToggle={(status) => toggleFilter("status", status)}
          />
        </div>
        <EndpointDiagnostics
          endpoints={endpoints}
          requestTiming={filteredData.requestTiming}
          activeFilter={filters.path}
          onToggle={(path) => toggleFilter("path", path)}
        />
      </section>

      <section id="diagnostics" className="scroll-mt-header space-y-4">
        <DataQualityPanel diagnostics={parseDiagnostics} />
      </section>

      <section id="sources" className="scroll-mt-header space-y-4">
        <SectionHeading
          title="Sources"
          description="Top client IPs, requested paths, referrers, and user-agent mix."
        />
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          <TopIpAddressesChart
            data={topIp}
            suspiciousIps={suspiciousIps}
            totalRequests={requestStats.totalRequests}
            activeFilter={filters.ipAddress}
            onToggle={(ip) => toggleFilter("ipAddress", ip)}
            onInspect={handleInspectIp}
          />
          <TopRequestedUrlsChart
            data={topRequestedUrls}
            totalRequests={requestStats.totalRequests}
            activeFilter={filters.path}
            onToggle={(path) => toggleFilter("path", path)}
          />
          <TopReferringUrlsChart
            data={topReferrers}
            totalRequests={requestStats.totalRequests}
            activeFilter={filters.referer}
            onToggle={(referrer) => toggleFilter("referer", referrer)}
          />
        </div>
        <ClientInsightsPanel data={clientMix} />
      </section>

      <IpInspectorDialog
        ip={selectedIp}
        parsedLines={parsedLines}
        onOpenChange={(open) => {
          if (!open) setSelectedIp(null);
        }}
        onFilterByIp={(ip) => setFilterValue("ipAddress", ip)}
        activeFilter={filters.ipAddress}
      />
    </div>
  );
}

export default Dashboard;
