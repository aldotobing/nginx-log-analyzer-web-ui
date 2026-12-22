"use client";

import { useMemo, useState } from "react";
import {
  ChevronLeft,
  ChevronRight,
  Search,
  ShieldAlert,
  X,
} from "lucide-react";
import { attackPillClass } from "@/lib/attack-styles";
import { formatLogTime, formatNumber } from "@/lib/format";
import type { AttackEvent } from "@/lib/types";

interface RecentAttacksTableProps {
  data: AttackEvent[];
  onInspectIp?: (ip: string) => void;
  className?: string;
}

const PAGE_SIZE = 8;

export function RecentAttacksTable({
  data,
  onInspectIp,
  className = "",
}: RecentAttacksTableProps) {
  const [search, setSearch] = useState("");
  const [attackTypeFilter, setAttackTypeFilter] = useState("");
  const [page, setPage] = useState(0);

  const attackTypes = useMemo(
    () => Array.from(new Set(data.map((item) => item.attackType))).sort(),
    [data]
  );

  const activeAttackTypeFilter =
    attackTypeFilter && attackTypes.includes(attackTypeFilter)
      ? attackTypeFilter
      : "";

  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase();
    return data.filter((item) => {
      if (
        activeAttackTypeFilter &&
        item.attackType !== activeAttackTypeFilter
      ) {
        return false;
      }
      if (!query) return true;

      return [
        item.requestPath,
        item.fullPath ?? "",
        item.ipAddress,
        item.attackType,
        item.method ?? "",
      ].some((value) => value.toLowerCase().includes(query));
    });
  }, [data, search, activeAttackTypeFilter]);

  const pageCount = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const currentPage = Math.min(page, pageCount - 1);
  const startIndex = currentPage * PAGE_SIZE;
  const pageRows = filtered.slice(startIndex, startIndex + PAGE_SIZE);
  const endIndex = Math.min(startIndex + PAGE_SIZE, filtered.length);
  const hasControls =
    search.trim().length > 0 || activeAttackTypeFilter.length > 0;

  return (
    <section className={`panel overflow-hidden ${className}`}>
      <div className="panel-header">
        <div className="flex items-start gap-3">
          <div className="icon-tile">
            <ShieldAlert className="h-4 w-4" />
          </div>
          <div>
            <h2 className="text-base font-semibold">Recent attacks</h2>
            <p className="mt-0.5 text-xs leading-5 app-muted">
              Latest detected attack requests. Search or narrow by type.
            </p>
          </div>
        </div>
        <span className="pill">{formatNumber(data.length)} events</span>
      </div>

      <div className="panel-body">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 app-muted" />
            <input
              type="text"
              value={search}
              onChange={(event) => {
                setSearch(event.target.value);
                setPage(0);
              }}
              placeholder="Search path, IP, method, or type..."
              className="input pl-9 pr-9"
              aria-label="Search recent attacks"
            />
            {search && (
              <button
                type="button"
                onClick={() => {
                  setSearch("");
                  setPage(0);
                }}
                className="absolute right-2 top-1/2 grid h-6 w-6 -translate-y-1/2 place-items-center rounded app-muted hover:text-[var(--app-text)]"
                aria-label="Clear search"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>

          <select
            value={activeAttackTypeFilter}
            onChange={(event) => {
              setAttackTypeFilter(event.target.value);
              setPage(0);
            }}
            className="input sm:w-48"
            aria-label="Filter by attack type"
          >
            <option value="">All attack types</option>
            {attackTypes.map((type) => (
              <option key={type} value={type}>
                {type}
              </option>
            ))}
          </select>

          {hasControls && (
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => {
                setSearch("");
                setAttackTypeFilter("");
                setPage(0);
              }}
            >
              <X className="h-3.5 w-3.5" />
              Clear
            </button>
          )}
        </div>

        <div className="custom-scrollbar mt-4 overflow-x-auto">
          <table className="w-full min-w-[680px] text-left text-sm">
            <thead>
              <tr className="border-b border-[var(--app-border)] text-xs app-muted">
                <th className="px-2 py-2 font-semibold">Time</th>
                <th className="px-2 py-2 font-semibold">Type</th>
                <th className="px-2 py-2 font-semibold">IP</th>
                <th className="px-2 py-2 font-semibold">Request</th>
              </tr>
            </thead>
            <tbody>
              {pageRows.length === 0 ? (
                <tr>
                  <td
                    colSpan={4}
                    className="py-10 text-center text-sm app-muted"
                  >
                    No security events match these filters.
                  </td>
                </tr>
              ) : (
                pageRows.map((event, index) => (
                  <tr
                    key={`${event.timestamp}-${event.ipAddress}-${event.requestPath}-${startIndex + index}`}
                    className="border-b border-[var(--app-border)] align-top last:border-b-0"
                  >
                    <td
                      className="whitespace-nowrap px-2 py-2.5 text-xs app-muted"
                      title={event.timestamp}
                    >
                      {formatLogTime(event.timestamp)}
                    </td>
                    <td className="px-2 py-2.5">
                      <span className={attackPillClass(event.attackType)}>
                        {event.attackType}
                      </span>
                    </td>
                    <td className="px-2 py-2.5 font-mono text-xs">
                      {onInspectIp ? (
                        <button
                          type="button"
                          onClick={() => onInspectIp(event.ipAddress)}
                          className="link text-left"
                          title={`Inspect ${event.ipAddress}`}
                        >
                          {event.ipAddress}
                        </button>
                      ) : (
                        event.ipAddress
                      )}
                    </td>
                    <td className="px-2 py-2.5 text-xs">
                      {event.method && (
                        <span className="mr-1.5 font-mono font-semibold">
                          {event.method}
                        </span>
                      )}
                      <span
                        className="break-all font-mono app-muted"
                        title={event.fullPath || event.requestPath}
                      >
                        {event.requestPath}
                      </span>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <div className="mt-4 flex flex-col items-start justify-between gap-3 border-t border-[var(--app-border)] pt-4 text-xs app-muted sm:flex-row sm:items-center">
          <span>
            {filtered.length === 0
              ? "Showing 0 events"
              : `Showing ${startIndex + 1}–${endIndex} of ${filtered.length} events`}
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              className="btn btn-sm px-2"
              onClick={() => setPage(Math.max(0, currentPage - 1))}
              disabled={currentPage === 0}
              aria-label="Previous page"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <span className="tabular-nums">
              Page {currentPage + 1} of {pageCount}
            </span>
            <button
              type="button"
              className="btn btn-sm px-2"
              onClick={() => setPage(Math.min(pageCount - 1, currentPage + 1))}
              disabled={currentPage >= pageCount - 1}
              aria-label="Next page"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}

export default RecentAttacksTable;
