"use client";

import {
  useCallback,
  useEffect,
  useState,
  useSyncExternalStore,
  type FormEvent,
} from "react";
import { flushSync } from "react-dom";
import type { LucideIcon } from "lucide-react";
import {
  ArrowRight,
  BarChart3,
  FileText,
  Globe,
  History,
  Loader2,
  Radio,
  RotateCw,
  Wifi,
} from "lucide-react";
import { Dashboard } from "@/components/Dashboard";
import { DarkModeToggle } from "@/components/DarkModeToggle";
import {
  ClearHistoryButton,
  HistoryList,
} from "@/components/HistoryList";
import { HistoryDrawer } from "@/components/HistoryDrawer";
import { LiveDashboard } from "@/components/LiveDashboard";
import { LogUploader } from "@/components/LogUploader";
import { classifyAttackBehavior } from "@/lib/behavior";
import { formatDateTime, formatNumber } from "@/lib/format";
import {
  clearHistory,
  createHistoryEntry,
  createHistoryId,
  deleteHistoryEntry,
  getHistoryEntry,
  listHistory,
  saveHistoryEntry,
  type HistoryMeta,
} from "@/lib/history";
import { aggregateLogData } from "@/lib/log-aggregator";
import { clearFiltersFromUrl } from "@/lib/url-state";
import type { LogData, ParsedLogLine, ParsedLogResult } from "@/lib/types";

type Analysis =
  | {
      type: "file";
      stats: LogData;
      parsedLines: ParsedLogLine[];
      sourceLabel: string;
      sourceType: "file" | "url";
      createdAt: number;
      historyId?: string;
    }
  | { type: "live"; wsUrl: string };

type ViewTransitionDocument = Document & {
  startViewTransition?: (callback: () => void) => unknown;
};

const subscribeNoop = () => () => {};
const getClientSnapshot = () => true;
const getServerSnapshot = () => false;

function prefersReducedMotion(): boolean {
  return (
    typeof window !== "undefined" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}

function runViewTransition(update: () => void) {
  if (typeof document === "undefined") {
    update();
    return;
  }
  const doc = document as ViewTransitionDocument;
  if (doc.startViewTransition && !prefersReducedMotion()) {
    doc.startViewTransition(() => {
      flushSync(update);
    });
    return;
  }
  update();
}

function getInitialDarkMode() {
  if (typeof window === "undefined") return false;
  const storedTheme = localStorage.getItem("darkMode");
  const prefersDark = window.matchMedia("(prefers-color-scheme: dark)").matches;
  if (storedTheme === null) return prefersDark;
  try {
    return JSON.parse(storedTheme) === true;
  } catch {
    return prefersDark;
  }
}

export default function Home() {
  const [analysis, setAnalysis] = useState<Analysis | null>(null);
  const [isDarkMode, setIsDarkMode] = useState(getInitialDarkMode);
  const isLoaded = useSyncExternalStore(
    subscribeNoop,
    getClientSnapshot,
    getServerSnapshot
  );
  const [wsUrl, setWsUrl] = useState("");
  const [intakeError, setIntakeError] = useState<string | null>(null);

  const [historyEntries, setHistoryEntries] = useState<HistoryMeta[]>([]);
  const [historyLoading, setHistoryLoading] = useState(true);
  const [historyError, setHistoryError] = useState<string | null>(null);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [openingHistoryId, setOpeningHistoryId] = useState<string | null>(null);

  useEffect(() => {
    if (!isLoaded) return;
    document.documentElement.classList.toggle("dark", isDarkMode);
    localStorage.setItem("darkMode", JSON.stringify(isDarkMode));
  }, [isDarkMode, isLoaded]);

  useEffect(() => {
    if (!isLoaded) return;
    let cancelled = false;
    listHistory()
      .then((entries) => {
        if (cancelled) return;
        setHistoryEntries(entries);
        setHistoryError(null);
      })
      .catch(() => {
        if (cancelled) return;
        setHistoryError(
          "History storage is unavailable in this browser. Analyses still work normally."
        );
      })
      .finally(() => {
        if (cancelled) return;
        setHistoryLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [isLoaded]);

  const handleLogParsed = useCallback((result: ParsedLogResult) => {
    const id = createHistoryId();
    const createdAt = Date.now();
    const sourceType = result.sourceType ?? "file";
    const entry = createHistoryEntry(result, { id, createdAt, sourceType });

    runViewTransition(() => {
      setAnalysis({
        type: "file",
        stats: result.stats,
        parsedLines: result.parsedLines,
        sourceLabel: entry.sourceLabel,
        sourceType: entry.sourceType,
        createdAt,
        historyId: id,
      });
    });

    saveHistoryEntry(entry)
      .then(() => listHistory())
      .then((entries) => {
        setHistoryEntries(entries);
        setHistoryError(null);
      })
      .catch(() => {
        setHistoryError(
          "This report could not be saved to history. Browser storage may be unavailable or full."
        );
      });
  }, []);

  const handleConnectSubmit = (event: FormEvent) => {
    event.preventDefault();
    const trimmedUrl = wsUrl.trim();
    if (!trimmedUrl) {
      setIntakeError("Enter a WebSocket URL to connect.");
      return;
    }
    setIntakeError(null);
    runViewTransition(() => {
      setWsUrl(trimmedUrl);
      setAnalysis({ type: "live", wsUrl: trimmedUrl });
    });
  };

  const handleNewAnalysis = () => {
    clearFiltersFromUrl();
    setHistoryOpen(false);
    runViewTransition(() => {
      setAnalysis(null);
      setWsUrl("");
      setIntakeError(null);
    });
  };

  const handleOpenHistory = useCallback(
    async (id: string) => {
      if (openingHistoryId) return;
      setOpeningHistoryId(id);
      try {
        const entry = await getHistoryEntry(id);
        if (!entry) {
          setHistoryEntries((prev) => prev.filter((item) => item.id !== id));
          setHistoryError("That analysis is no longer stored in history.");
          return;
        }
        const parsedLines = classifyAttackBehavior(entry.parsedLines);
        const stats = aggregateLogData(parsedLines, {}, entry.diagnostics);
        const next: Analysis = {
          type: "file",
          stats,
          parsedLines,
          sourceLabel: entry.sourceLabel,
          sourceType: entry.sourceType,
          createdAt: entry.createdAt,
          historyId: entry.id,
        };
        clearFiltersFromUrl();
        runViewTransition(() => {
          setHistoryOpen(false);
          setAnalysis(next);
        });
      } catch {
        setHistoryError("Could not open that analysis from history.");
      } finally {
        setOpeningHistoryId(null);
      }
    },
    [openingHistoryId]
  );

  const handleDeleteHistory = useCallback(async (id: string) => {
    try {
      await deleteHistoryEntry(id);
      setHistoryEntries((prev) => prev.filter((item) => item.id !== id));
      setAnalysis((prev) =>
        prev && prev.type === "file" && prev.historyId === id
          ? { ...prev, historyId: undefined }
          : prev
      );
      setHistoryError(null);
    } catch {
      setHistoryError("Could not remove that history entry.");
    }
  }, []);

  const handleClearHistory = useCallback(async () => {
    try {
      await clearHistory();
      setHistoryEntries([]);
      setAnalysis((prev) =>
        prev && prev.type === "file" ? { ...prev, historyId: undefined } : prev
      );
      setHistoryError(null);
    } catch {
      setHistoryError("Could not clear history.");
    }
  }, []);

  const viewKey =
    analysis === null
      ? "home"
      : analysis.type === "live"
        ? "live"
        : `file-${analysis.historyId ?? analysis.createdAt}`;

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [viewKey]);

  if (!isLoaded) {
    return (
      <div className="boot-screen">
        <div className="boot-mark">
          <BarChart3 className="h-5 w-5" strokeWidth={1.8} />
        </div>
        <Loader2 className="h-4 w-4 animate-spin app-accent" />
      </div>
    );
  }

  const activeHistoryId =
    analysis?.type === "file" ? analysis.historyId ?? null : null;

  return (
    <div className="flex min-h-screen flex-col text-[var(--app-text)]">
      <header className="no-print site-header sticky top-0 z-40">
        <div className="mx-auto flex h-14 w-full max-w-7xl items-center justify-between gap-3 px-4 sm:px-6 lg:px-8">
          <div className="flex min-w-0 items-center gap-2.5">
            <div className="brand-mark" aria-hidden="true">
              <BarChart3 className="h-4 w-4" strokeWidth={1.8} />
            </div>
            <p className="truncate text-sm font-semibold tracking-[-0.01em]">
              HTTP Log Analyzer
            </p>
          </div>

          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => setHistoryOpen(true)}
              aria-label={`Open analysis history${
                historyEntries.length > 0
                  ? ` (${historyEntries.length} saved)`
                  : ""
              }`}
              title="Open analysis history"
            >
              <History className="h-3.5 w-3.5" strokeWidth={1.8} />
              <span className="hidden sm:inline">History</span>
              {historyEntries.length > 0 && (
                <span className="history-count">{historyEntries.length}</span>
              )}
            </button>
            {analysis && (
              <button
                type="button"
                className="btn btn-sm"
                onClick={handleNewAnalysis}
                aria-label="Start a new analysis"
              >
                <RotateCw className="h-3.5 w-3.5" strokeWidth={1.8} />
                <span className="hidden sm:inline">New analysis</span>
              </button>
            )}
            <DarkModeToggle
              isDarkMode={isDarkMode}
              toggleDarkMode={() => setIsDarkMode((prev) => !prev)}
            />
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-7xl flex-1 px-4 pb-16 pt-6 sm:px-6 sm:pt-8 lg:px-8">
        <div key={viewKey} className="page-enter">
          {analysis?.type === "file" ? (
            <div className="space-y-5">
              <ReportHeader
                title="Access log report"
                source={analysis.sourceLabel}
                icon={analysis.sourceType === "url" ? Globe : FileText}
                sourceType={analysis.sourceType}
                createdAt={analysis.createdAt}
                historyId={analysis.historyId}
                requestCount={analysis.stats.requestStats.totalRequests}
                parsedLineCount={analysis.parsedLines.length}
              />
              <Dashboard
                stats={analysis.stats}
                parsedLines={analysis.parsedLines}
                sourceLabel={analysis.sourceLabel}
              />
            </div>
          ) : analysis?.type === "live" ? (
            <div className="space-y-5">
              <ReportHeader
                title="Live traffic report"
                source="WebSocket stream"
                icon={Radio}
              />
              <LiveDashboard wsUrl={analysis.wsUrl} />
            </div>
          ) : (
            <div className="landing-stack">
              <section className="hero-layout">
                <div className="hero-copy">
                  <h1 className="hero-title">
                    Make sense of
                    <br />
                    <span className="hero-title-em">your access logs.</span>
                  </h1>
                  <p className="hero-lead">
                    Parse Nginx and Apache access logs from local files, a URL,
                    or a live WebSocket stream. See traffic, errors, and attack
                    patterns without sending logs to a server.
                  </p>

                  <div className="hero-actions">
                    <a href="#analyze" className="hero-cta">
                      Analyze a log
                      <ArrowRight className="h-4 w-4" strokeWidth={1.8} />
                    </a>
                    <a href="#history" className="hero-link">
                      Recent analyses
                      {historyEntries.length > 0 && (
                        <span className="hero-count">
                          {historyEntries.length}
                        </span>
                      )}
                    </a>
                  </div>
                </div>

                <aside className="hero-panel" aria-label="Supported inputs">
                  <div className="hero-panel-header">
                    <span>Supported inputs</span>
                    <span className="text-[11px] app-muted">
                      Processed on this device
                    </span>
                  </div>
                  <dl className="hero-facts">
                    <div>
                      <dt>Files</dt>
                      <dd>.log, .txt, .gz</dd>
                    </div>
                    <div>
                      <dt>Remote</dt>
                      <dd>URL fetch</dd>
                    </div>
                    <div>
                      <dt>Live</dt>
                      <dd>WebSocket stream</dd>
                    </div>
                    <div>
                      <dt>Parsers</dt>
                      <dd>Nginx, Apache</dd>
                    </div>
                  </dl>
                  <div className="hero-example">
                    <p>Example access log line</p>
                    <code>
                      203.0.113.7 - - [22/Dec/2026:10:59:59 +0000]
                      &quot;GET /admin/config.php HTTP/1.1&quot; 404 512
                      &quot;-&quot; &quot;curl/8.7.1&quot;
                    </code>
                  </div>
                </aside>
              </section>

              <section id="analyze" className="scroll-mt-header">
                <div className="section-heading">
                  <div>
                    <h2 className="section-title">Analyze a source</h2>
                    <p className="section-note mt-1">
                      Parsing runs in this browser.
                    </p>
                  </div>
                </div>

                <div className="mt-4 grid gap-4 lg:grid-cols-12">
                  <section className="panel lg:col-span-7">
                    <div className="panel-header">
                      <div>
                        <h3 className="text-base font-semibold tracking-[-0.01em]">
                          File or URL
                        </h3>
                        <p className="mt-0.5 text-xs leading-5 app-muted">
                          Drop an access log, bundle several files, or fetch one
                          from a URL.
                        </p>
                      </div>
                    </div>
                    <div className="p-4 sm:p-5">
                      <LogUploader onLogParsed={handleLogParsed} />
                    </div>
                  </section>

                  <div className="flex flex-col gap-4 lg:col-span-5">
                    <section className="panel">
                      <div className="panel-header">
                        <div>
                          <h3 className="text-base font-semibold tracking-[-0.01em]">
                            Live stream
                          </h3>
                          <p className="mt-0.5 text-xs leading-5 app-muted">
                            Connect to a WebSocket that emits access-log lines.
                          </p>
                        </div>
                      </div>
                      <div className="panel-body">
                        {intakeError && (
                          <div className="alert-error mb-3" role="alert">
                            <p>{intakeError}</p>
                          </div>
                        )}
                        <form
                          onSubmit={handleConnectSubmit}
                          className="space-y-3"
                        >
                          <div>
                            <label
                              htmlFor="ws-url-input"
                              className="text-xs font-semibold app-muted"
                            >
                              WebSocket URL
                            </label>
                            <input
                              id="ws-url-input"
                              type="text"
                              inputMode="url"
                              autoCapitalize="none"
                              autoCorrect="off"
                              spellCheck={false}
                              value={wsUrl}
                              onChange={(event) => {
                                setWsUrl(event.target.value);
                                if (intakeError) setIntakeError(null);
                              }}
                              placeholder="ws://localhost:1234"
                              className="input mt-1.5 font-mono"
                            />
                          </div>
                          <button
                            type="submit"
                            className="btn btn-primary w-full"
                            disabled={!wsUrl.trim()}
                          >
                            <Wifi className="h-4 w-4" strokeWidth={1.8} />
                            Connect live stream
                          </button>
                          <p className="text-xs leading-5 app-muted">
                            The stream must emit one HTTP access-log line per
                            WebSocket message.
                          </p>
                        </form>
                      </div>
                    </section>

                    <section className="panel">
                      <div className="p-4 sm:p-5">
                        <h3 className="text-sm font-semibold">
                          How processing works
                        </h3>
                        <ul className="processing-notes">
                          <li>Parsing runs in a Web Worker in this tab.</li>
                          <li>
                            Completed file and URL reports can be saved to local
                            history.
                          </li>
                          <li>
                            Live streams stay in memory and are never stored.
                          </li>
                        </ul>
                      </div>
                    </section>
                  </div>
                </div>
              </section>

              <section id="history" className="scroll-mt-header">
                <div className="section-heading">
                  <div>
                    <h2 className="section-title">Recent analyses</h2>
                    <p className="section-note mt-1">
                      Reopen recent file and URL reports without uploading
                      again.
                    </p>
                  </div>
                  <div className="flex items-center gap-2 self-start sm:self-end">
                    {historyEntries.length > 0 && (
                      <span className="text-xs app-muted">
                        {historyEntries.length} saved
                      </span>
                    )}
                    <ClearHistoryButton
                      count={historyEntries.length}
                      onClear={handleClearHistory}
                      disabled={
                        historyLoading || openingHistoryId !== null
                      }
                    />
                  </div>
                </div>

                {historyError && (
                  <div className="alert-error mt-4" role="alert">
                    <p>{historyError}</p>
                  </div>
                )}

                <div className="panel mt-4 p-3 sm:p-4">
                  <HistoryList
                    entries={historyEntries}
                    loading={historyLoading}
                    openingId={openingHistoryId}
                    activeId={activeHistoryId}
                    onOpen={handleOpenHistory}
                    onDelete={handleDeleteHistory}
                  />
                </div>
              </section>
            </div>
          )}
        </div>
      </main>

      <footer className="no-print border-t border-[var(--app-border)]">
        <div className="mx-auto flex w-full max-w-7xl flex-col items-center justify-between gap-2 px-4 py-5 text-xs app-muted sm:flex-row sm:px-6 lg:px-8">
          <p>HTTP Log Analyzer · Local-first access log analysis</p>
          <a
            href="https://github.com/aldotobing"
            target="_blank"
            rel="noopener noreferrer"
            aria-label="Aldo Tobing on GitHub"
            className="font-medium transition-colors hover:text-[var(--app-text)]"
          >
            GitHub
          </a>
        </div>
      </footer>

      <HistoryDrawer
        open={historyOpen}
        onOpenChange={setHistoryOpen}
        entries={historyEntries}
        loading={historyLoading}
        openingId={openingHistoryId}
        activeId={activeHistoryId}
        error={historyError}
        onOpenEntry={handleOpenHistory}
        onDeleteEntry={handleDeleteHistory}
        onClear={handleClearHistory}
      />
    </div>
  );
}

function ReportHeader({
  title,
  source,
  icon: Icon,
  sourceType,
  createdAt,
  historyId,
  requestCount,
  parsedLineCount,
}: {
  title: string;
  source: string;
  icon: LucideIcon;
  sourceType?: "file" | "url";
  createdAt?: number;
  historyId?: string;
  requestCount?: number;
  parsedLineCount?: number;
}) {
  return (
    <div className="report-masthead">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            {sourceType && (
              <span className="pill">
                {sourceType === "url" ? "Fetched URL" : "Local file"}
              </span>
            )}
            {historyId && <span className="pill pill-ok">Saved locally</span>}
          </div>
          <h1 className="mt-2 text-2xl font-semibold tracking-[-0.03em] sm:text-3xl">
            {title}
          </h1>
          <p
            className="mt-2 flex min-w-0 items-center gap-2 text-xs app-muted"
            title={source}
          >
            <Icon className="h-3.5 w-3.5 shrink-0" strokeWidth={1.8} />
            <span className="truncate font-mono">{source}</span>
          </p>
        </div>

        {requestCount !== undefined && parsedLineCount !== undefined && (
          <div className="flex flex-wrap items-center gap-2">
            <span className="pill pill-ok">
              {formatNumber(requestCount)} requests
            </span>
            <span className="pill">
              {formatNumber(parsedLineCount)} parsed lines
            </span>
            {createdAt !== undefined && (
              <span className="pill">
                {formatDateTime(createdAt)} UTC
              </span>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
