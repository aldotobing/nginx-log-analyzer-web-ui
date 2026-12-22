"use client";

import {
  useCallback,
  useEffect,
  useState,
  useSyncExternalStore,
  type FormEvent,
} from "react";
import type { LucideIcon } from "lucide-react";
import {
  BarChart3,
  CheckCircle2,
  FileText,
  Loader2,
  Radio,
  RotateCw,
  ShieldCheck,
  Upload,
  Wifi,
} from "lucide-react";
import { Dashboard } from "@/components/Dashboard";
import { DarkModeToggle } from "@/components/DarkModeToggle";
import { LiveDashboard } from "@/components/LiveDashboard";
import { LogUploader } from "@/components/LogUploader";
import { formatNumber } from "@/lib/format";
import { clearFiltersFromUrl } from "@/lib/url-state";
import type { LogData, ParsedLogLine, ParsedLogResult } from "@/lib/types";

type Analysis =
  | {
      type: "file";
      stats: LogData;
      parsedLines: ParsedLogLine[];
      sourceLabel: string;
    }
  | { type: "live"; wsUrl: string };

const subscribeNoop = () => () => {};
const getClientSnapshot = () => true;
const getServerSnapshot = () => false;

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

  useEffect(() => {
    if (!isLoaded) return;
    document.documentElement.classList.toggle("dark", isDarkMode);
    localStorage.setItem("darkMode", JSON.stringify(isDarkMode));
  }, [isDarkMode, isLoaded]);

  const handleLogParsed = useCallback((result: ParsedLogResult) => {
    setAnalysis({
      type: "file",
      stats: result.stats,
      parsedLines: result.parsedLines,
      sourceLabel: result.sourceLabel?.trim() || "Uploaded log",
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
    setWsUrl(trimmedUrl);
    setAnalysis({ type: "live", wsUrl: trimmedUrl });
  };

  const handleNewAnalysis = () => {
    setAnalysis(null);
    setWsUrl("");
    setIntakeError(null);
    clearFiltersFromUrl();
  };

  if (!isLoaded) {
    return (
      <div className="grid min-h-screen place-items-center bg-[var(--app-bg)] text-[var(--app-text)]">
        <Loader2 className="h-6 w-6 animate-spin app-accent" />
      </div>
    );
  }

  return (
    <div className="flex min-h-screen flex-col bg-[var(--app-bg)] text-[var(--app-text)]">
      <header className="app-header sticky top-0 z-40 border-b border-[var(--app-border)]">
        <div className="mx-auto flex h-16 w-full max-w-7xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
          <div className="flex min-w-0 items-center gap-2.5">
            <div className="icon-tile">
              <BarChart3 className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold">
                HTTP Log Analyzer
              </p>
              <p className="hidden text-xs app-muted sm:block">
                HTTP access log analysis
              </p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            {analysis && (
              <button
                type="button"
                className="btn btn-sm"
                onClick={handleNewAnalysis}
                aria-label="Start a new analysis"
              >
                <RotateCw className="h-3.5 w-3.5" />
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

      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
        {analysis?.type === "file" ? (
          <div className="space-y-5">
            <ReportHeader
              title="Access log report"
              source={analysis.sourceLabel}
              icon={FileText}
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
          <div className="space-y-5">
            <div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="eyebrow">Workspace</p>
                <span className="pill pill-ok">
                  <ShieldCheck className="h-3.5 w-3.5" />
                  Parsed locally in your browser
                </span>
              </div>
              <h1 className="mt-1 text-2xl font-semibold tracking-tight">
                Analyze HTTP access logs
              </h1>
              <p className="mt-2 max-w-2xl text-sm leading-6 app-muted">
                Upload one or more log files, fetch one from a URL, or connect
                to a live WebSocket stream. Parsing runs entirely in your
                browser.
              </p>
            </div>

            <div className="grid gap-4 lg:grid-cols-2">
              <section className="panel overflow-hidden">
                <div className="panel-header">
                  <div className="flex items-start gap-3">
                    <div className="icon-tile">
                      <Upload className="h-4 w-4" />
                    </div>
                    <div>
                      <h2 className="text-base font-semibold">File or URL</h2>
                      <p className="mt-0.5 text-xs leading-5 app-muted">
                        Drop an HTTP access log, or fetch one from a URL.
                      </p>
                    </div>
                  </div>
                </div>
                <div className="panel-body">
                  <LogUploader onLogParsed={handleLogParsed} />
                </div>
              </section>

              <section className="panel overflow-hidden">
                <div className="panel-header">
                  <div className="flex items-start gap-3">
                    <div className="icon-tile">
                      <Radio className="h-4 w-4" />
                    </div>
                    <div>
                      <h2 className="text-base font-semibold">Live stream</h2>
                      <p className="mt-0.5 text-xs leading-5 app-muted">
                        Connect to a WebSocket that emits access-log lines.
                      </p>
                    </div>
                  </div>
                </div>
                <div className="panel-body">
                  {intakeError && (
                    <div className="alert-error mb-3" role="alert">
                      <p>{intakeError}</p>
                    </div>
                  )}
                  <form onSubmit={handleConnectSubmit} className="space-y-3">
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
                      <Wifi className="h-4 w-4" />
                      Connect live stream
                    </button>
                    <p className="text-xs leading-5 app-muted">
                      Use a streamer that emits one HTTP access-log line per
                      WebSocket message.
                    </p>
                  </form>
                </div>
              </section>
            </div>
          </div>
        )}
      </main>

      <footer className="border-t border-[var(--app-border)]">
        <div className="mx-auto flex w-full max-w-7xl flex-col items-center justify-between gap-2 px-4 py-4 text-xs app-muted sm:flex-row sm:px-6 lg:px-8">
          <p>HTTP Log Analyzer · Browser-based access log analysis</p>
          <a
            href="https://github.com/aldotobing"
            target="_blank"
            rel="noopener noreferrer"
            aria-label="Aldo Tobing on GitHub"
            className="inline-flex items-center gap-1.5 font-medium transition-colors hover:text-[var(--app-text)]"
          >
            <svg
              viewBox="0 0 24 24"
              aria-hidden="true"
              className="h-3.5 w-3.5 fill-current"
            >
              <path d="M12 .297c-6.63 0-12 5.373-12 12 0 5.303 3.438 9.8 8.205 11.385.6.113.82-.258.82-.577 0-.285-.01-1.04-.015-2.04-3.338.724-4.042-1.61-4.042-1.61C4.422 18.07 3.633 17.7 3.633 17.7c-1.087-.744.084-.729.084-.729 1.205.084 1.838 1.236 1.838 1.236 1.07 1.835 2.809 1.305 3.495.998.108-.776.417-1.305.76-1.605-2.665-.3-5.466-1.332-5.466-5.93 0-1.31.465-2.38 1.235-3.22-.135-.303-.54-1.523.105-3.176 0 0 1.005-.322 3.3 1.23.96-.267 1.98-.399 3-.405 1.02.006 2.04.138 3 .405 2.28-1.552 3.285-1.23 3.285-1.23.645 1.653.24 2.873.12 3.176.765.84 1.23 1.91 1.23 3.22 0 4.61-2.805 5.625-5.475 5.92.42.36.81 1.096.81 2.22 0 1.606-.015 2.896-.015 3.286 0 .315.21.69.825.57C20.565 22.092 24 17.592 24 12.297c0-6.627-5.373-12-12-12" />
            </svg>
            Aldo Tobing
          </a>
        </div>
      </footer>
    </div>
  );
}

function ReportHeader({
  title,
  source,
  icon: Icon,
  requestCount,
  parsedLineCount,
}: {
  title: string;
  source: string;
  icon: LucideIcon;
  requestCount?: number;
  parsedLineCount?: number;
}) {
  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
      <div className="min-w-0">
        <p className="eyebrow">Analysis report</p>
        <h1 className="mt-1 text-xl font-semibold tracking-tight sm:text-2xl">
          {title}
        </h1>
        <p
          className="mt-1.5 flex min-w-0 items-center gap-1.5 text-sm app-muted"
          title={source}
        >
          <Icon className="h-3.5 w-3.5 shrink-0" />
          <span className="truncate">{source}</span>
        </p>
      </div>
      {requestCount !== undefined && parsedLineCount !== undefined && (
        <div className="flex flex-wrap items-center gap-2">
          <span className="pill pill-ok">
            <CheckCircle2 className="h-3.5 w-3.5" />
            {formatNumber(requestCount)} requests
          </span>
          <span className="pill">
            {formatNumber(parsedLineCount)} parsed lines
          </span>
        </div>
      )}
    </div>
  );
}
