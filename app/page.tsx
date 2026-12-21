"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import type { LucideIcon } from "lucide-react";
import {
  BarChart3,
  CheckCircle2,
  FileText,
  Loader2,
  Radio,
  RotateCw,
  Upload,
  Wifi,
} from "lucide-react";
import { Dashboard } from "@/components/Dashboard";
import { DarkModeToggle } from "@/components/DarkModeToggle";
import { LiveDashboard } from "@/components/LiveDashboard";
import { LogUploader } from "@/components/LogUploader";
import { formatNumber } from "@/lib/format";
import type { LogData, ParsedLogLine, ParsedLogResult } from "@/lib/types";

type Analysis =
  | {
      type: "file";
      stats: LogData;
      parsedLines: ParsedLogLine[];
      sourceLabel: string;
    }
  | { type: "live"; wsUrl: string };

export default function Home() {
  const [analysis, setAnalysis] = useState<Analysis | null>(null);
  const [isDarkMode, setIsDarkMode] = useState(false);
  const [isLoaded, setIsLoaded] = useState(false);
  const [wsUrl, setWsUrl] = useState("");
  const [intakeError, setIntakeError] = useState<string | null>(null);

  useEffect(() => {
    const storedTheme = localStorage.getItem("darkMode");
    const prefersDark = window.matchMedia(
      "(prefers-color-scheme: dark)"
    ).matches;

    let nextDark = prefersDark;
    if (storedTheme !== null) {
      try {
        nextDark = JSON.parse(storedTheme) === true;
      } catch {
        nextDark = prefersDark;
      }
    }

    document.documentElement.classList.toggle("dark", nextDark);
    setIsDarkMode(nextDark);
    setIsLoaded(true);
  }, []);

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
  };

  if (!isLoaded) {
    return (
      <div className="grid min-h-screen place-items-center bg-[var(--app-bg)] text-[var(--app-text)]">
        <Loader2 className="h-6 w-6 animate-spin app-accent" />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[var(--app-bg)] text-[var(--app-text)]">
      <header className="sticky top-0 z-40 border-b border-[var(--app-border)] bg-[var(--app-bg)]">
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
                Nginx / Apache access logs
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

      <main className="mx-auto w-full max-w-7xl px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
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
              <p className="eyebrow">Workspace</p>
              <h1 className="mt-1 text-2xl font-semibold tracking-tight">
                Analyze access logs
              </h1>
              <p className="mt-2 max-w-2xl text-sm leading-6 app-muted">
                Upload an Nginx or Apache log, or connect to a live WebSocket
                stream. Parsing runs in your browser.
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
                        Drop an Nginx or Apache access log, or fetch one from a
                        URL.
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
                        placeholder="ws://localhost:8080"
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
                      Use a streamer that emits one Nginx access-log line per
                      WebSocket message.
                    </p>
                  </form>
                </div>
              </section>
            </div>
          </div>
        )}
      </main>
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
