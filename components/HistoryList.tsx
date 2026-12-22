"use client";

import { useState } from "react";
import {
  ArrowUpRight,
  Clock3,
  FileText,
  Globe,
  History,
  Loader2,
  ShieldAlert,
  Trash2,
  TriangleAlert,
} from "lucide-react";
import { formatBytes, formatNumber } from "@/lib/format";
import type { HistoryMeta } from "@/lib/history";

interface HistoryListProps {
  entries: HistoryMeta[];
  loading?: boolean;
  openingId?: string | null;
  activeId?: string | null;
  onOpen: (id: string) => void;
  onDelete: (id: string) => void;
  variant?: "landing" | "drawer";
}

export function formatHistoryTime(timestamp: number): string {
  const diff = Math.max(0, Date.now() - timestamp);
  if (diff < 45_000) return "Just now";
  const minutes = Math.floor(diff / 60_000);
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(diff / 3_600_000);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(diff / 86_400_000);
  if (days < 7) return `${days}d ago`;
  return new Date(timestamp).toLocaleDateString("en-US", {
    day: "numeric",
    month: "short",
    year: new Date(timestamp).getFullYear() === new Date().getFullYear()
      ? undefined
      : "numeric",
  });
}

function HistorySkeleton() {
  return (
    <div className="history-card animate-pulse pointer-events-none">
      <div className="flex w-full items-start gap-3 p-4">
        <div className="h-10 w-10 shrink-0 rounded-xl bg-subtle" />
        <div className="min-w-0 flex-1 space-y-2.5">
          <div className="h-3.5 w-2/3 rounded-full bg-subtle" />
          <div className="h-2.5 w-1/2 rounded-full bg-subtle" />
          <div className="flex gap-1.5 pt-1">
            <div className="h-5 w-20 rounded-full bg-subtle" />
            <div className="h-5 w-16 rounded-full bg-subtle" />
          </div>
        </div>
      </div>
    </div>
  );
}

export function HistoryList({
  entries,
  loading = false,
  openingId = null,
  activeId = null,
  onOpen,
  onDelete,
  variant = "landing",
}: HistoryListProps) {
  if (loading) {
    return (
      <div
        className={
          variant === "landing"
            ? "grid gap-3 md:grid-cols-2 xl:grid-cols-3"
            : "space-y-3"
        }
        aria-label="Loading analysis history"
      >
        <HistorySkeleton />
        <HistorySkeleton />
        {variant === "landing" && <HistorySkeleton />}
      </div>
    );
  }

  if (entries.length === 0) {
    return (
      <div className="history-empty">
        <div className="grid h-12 w-12 place-items-center rounded-xl border border-[var(--app-border)] bg-subtle">
          <History className="h-5 w-5 app-muted" strokeWidth={1.7} />
        </div>
        <div className="max-w-md text-center">
          <p className="text-sm font-semibold">No analyses yet</p>
          <p className="mt-1.5 text-xs leading-5 app-muted">
            Completed file and URL analyses appear here so you can reopen them
            instantly. History stays in this browser; live streams are never
            recorded.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div
      className={
        variant === "landing"
          ? "grid gap-3 md:grid-cols-2 xl:grid-cols-3"
          : "space-y-3"
      }
    >
      {entries.map((entry) => {
        const isOpening = openingId === entry.id;
        const isActive = activeId === entry.id;
        const isBusy = openingId !== null;
        return (
          <article
            key={entry.id}
            className={`history-card group ${
              isActive ? "history-card-active" : ""
            }`}
          >
            <button
              type="button"
              className="flex min-w-0 flex-1 items-start gap-3 p-4 text-left disabled:cursor-wait"
              onClick={() => onOpen(entry.id)}
              disabled={isBusy}
              aria-label={`Open analysis for ${entry.sourceLabel}`}
            >
              <span
                className={`history-source-icon ${
                  entry.sourceType === "url" ? "is-url" : "is-file"
                }`}
              >
                {isOpening ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : entry.sourceType === "url" ? (
                  <Globe className="h-4 w-4" strokeWidth={1.8} />
                ) : (
                  <FileText className="h-4 w-4" strokeWidth={1.8} />
                )}
              </span>

              <span className="min-w-0 flex-1">
                <span className="flex min-w-0 items-start justify-between gap-2">
                  <span
                    className="line-clamp-2 text-sm font-semibold leading-5 tracking-[-0.01em]"
                    title={entry.sourceLabel}
                  >
                    {entry.sourceLabel}
                  </span>
                  <span className="history-card-arrow mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center">
                    <ArrowUpRight
                      className="h-3.5 w-3.5"
                      strokeWidth={1.8}
                    />
                  </span>
                </span>

                <span className="mt-1 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[11px] app-muted">
                  <Clock3 className="h-3 w-3" strokeWidth={1.8} />
                  <span>{formatHistoryTime(entry.createdAt)}</span>
                  <span aria-hidden="true">·</span>
                  <span>{entry.sourceType === "url" ? "URL" : "File"}</span>
                  <span aria-hidden="true">·</span>
                  <span>{formatNumber(entry.parsedLineCount)} lines</span>
                </span>

                <span className="mt-3 flex flex-wrap items-center gap-1.5">
                  <span className="pill">
                    {formatNumber(entry.totalRequests)} requests
                  </span>
                  {entry.totalAttackAttempts > 0 && (
                    <span className="pill pill-danger">
                      <ShieldAlert className="h-3 w-3" strokeWidth={1.8} />
                      {formatNumber(entry.totalAttackAttempts)} attacks
                    </span>
                  )}
                  {entry.suspiciousIps > 0 && (
                    <span className="pill pill-warn">
                      {formatNumber(entry.suspiciousIps)} suspicious
                    </span>
                  )}
                  {entry.byteSize > 0 && (
                    <span className="pill">{formatBytes(entry.byteSize)}</span>
                  )}
                </span>

                {isOpening && (
                  <span className="mt-2 block text-[11px] font-medium app-accent">
                    Rebuilding report…
                  </span>
                )}
                {isActive && !isOpening && (
                  <span className="mt-2 block text-[11px] font-medium app-accent">
                    Currently open in this report
                  </span>
                )}
              </span>
            </button>

            <div className="flex shrink-0 flex-col items-center gap-1 pr-2.5 pt-3.5">
              <button
                type="button"
                className="history-delete grid h-7 w-7 place-items-center rounded-full"
                onClick={() => onDelete(entry.id)}
                disabled={isBusy}
                aria-label={`Remove ${entry.sourceLabel} from history`}
                title="Remove from history"
              >
                <Trash2 className="h-3.5 w-3.5" strokeWidth={1.8} />
              </button>
            </div>
          </article>
        );
      })}
    </div>
  );
}

interface ClearHistoryButtonProps {
  count: number;
  onClear: () => void | Promise<void>;
  disabled?: boolean;
}

export function ClearHistoryButton({
  count,
  onClear,
  disabled = false,
}: ClearHistoryButtonProps) {
  const [confirming, setConfirming] = useState(false);
  const [pending, setPending] = useState(false);

  if (count === 0) return null;

  if (!confirming) {
    return (
      <button
        type="button"
        className="btn btn-sm"
        onClick={() => setConfirming(true)}
        disabled={disabled}
      >
        <Trash2 className="h-3.5 w-3.5" />
        Clear history
      </button>
    );
  }

  const handleClear = async () => {
    setPending(true);
    try {
      await onClear();
      setConfirming(false);
    } finally {
      setPending(false);
    }
  };

  return (
    <div
      className="flex items-center gap-1.5 rounded-full border border-[color-mix(in_srgb,var(--app-danger)_28%,transparent)] bg-[color-mix(in_srgb,var(--app-danger)_8%,transparent)] py-1 pl-2.5 pr-1"
      role="group"
      aria-label="Confirm clearing history"
    >
      <TriangleAlert
        className="h-3.5 w-3.5 shrink-0 text-danger"
        strokeWidth={1.8}
      />
      <span className="text-[11px] font-medium">
        Clear {formatNumber(count)}?
      </span>
      <button
        type="button"
        className="rounded-full px-2 py-1 text-[11px] font-semibold app-muted transition-colors hover:text-[var(--app-text)]"
        onClick={() => setConfirming(false)}
        disabled={pending}
      >
        Cancel
      </button>
      <button
        type="button"
        className="rounded-full bg-[var(--app-danger)] px-2.5 py-1 text-[11px] font-semibold text-white transition-opacity hover:opacity-90 disabled:opacity-60"
        onClick={handleClear}
        disabled={pending}
      >
        {pending ? "Clearing…" : "Clear"}
      </button>
    </div>
  );
}
