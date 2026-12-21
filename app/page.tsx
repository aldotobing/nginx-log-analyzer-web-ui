"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  Activity,
  AlertTriangle,
  BarChart3,
  CheckCircle2,
  Clock,
  FileText,
  Github,
  Link,
  Lock,
  Radio,
  RotateCw,
  Search,
  Server,
  ShieldCheck,
  Terminal,
  Upload,
  Wifi,
} from "lucide-react";
import { Dashboard } from "../components/Dashboard";
import { DarkModeToggle } from "../components/DarkModeToggle";
import { LogUploader } from "../components/LogUploader";
import { LiveDashboard, type LogData } from "@/components/LiveDashboard";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

type AnalysisMode = "upload" | "live" | null;

const intakeOptions = [
  {
    label: "Nginx",
    asset: "/assets/img/nginx.png",
    tone: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
  },
  {
    label: "Apache",
    asset: "/assets/img/apache.png",
    tone: "bg-red-500/10 text-red-700 dark:text-red-300",
  },
];

const ledgerRows = [
  { time: "12:41:03", method: "GET", path: "/api/orders", code: "200", tone: "ok" },
  { time: "12:41:07", method: "POST", path: "/wp-login.php", code: "403", tone: "warn" },
  { time: "12:41:12", method: "GET", path: "/assets/app.js", code: "304", tone: "idle" },
  { time: "12:41:19", method: "DELETE", path: "/../../etc/passwd", code: "400", tone: "danger" },
  { time: "12:41:28", method: "GET", path: "/dashboard", code: "200", tone: "ok" },
];

const operationalMarks = [
  { label: "Files", value: ".log .txt", icon: FileText },
  { label: "Stream", value: "ws / wss", icon: Radio },
  { label: "Threats", value: "SQLi XSS", icon: ShieldCheck },
  { label: "Reports", value: "Interactive", icon: BarChart3 },
];

const containerVariants = {
  hidden: { opacity: 0 },
  visible: { opacity: 1, transition: { duration: 0.35, staggerChildren: 0.08 } },
};

const itemVariants = {
  hidden: { opacity: 0, y: 16 },
  visible: { opacity: 1, y: 0, transition: { duration: 0.35 } },
};

export default function Home() {
  const [logData, setLogData] = useState<LogData | null>(null);
  const [parsedLines, setParsedLines] = useState<any[]>([]);
  const [isDarkMode, setIsDarkMode] = useState(false);
  const [isLoaded, setIsLoaded] = useState(false);
  const [analysisMode, setAnalysisMode] = useState<AnalysisMode>(null);
  const [wsUrl, setWsUrl] = useState("");

  useEffect(() => {
    const savedTheme = localStorage.getItem("darkMode");
    const prefersDark = window.matchMedia("(prefers-color-scheme: dark)").matches;
    setIsDarkMode(savedTheme ? JSON.parse(savedTheme) : prefersDark);
    setIsLoaded(true);
  }, []);

  useEffect(() => {
    if (!isLoaded) return;

    localStorage.setItem("darkMode", JSON.stringify(isDarkMode));
    document.documentElement.classList.toggle("dark", isDarkMode);
  }, [isDarkMode, isLoaded]);

  const handleLogParsed = useCallback((data: { stats: LogData; parsedLines: any[] }) => {
    if (!data?.stats || !data?.parsedLines) return;

    setLogData(data.stats);
    setParsedLines(data.parsedLines);
    setAnalysisMode("upload");
  }, []);

  const toggleDarkMode = useCallback(() => {
    setIsDarkMode((prev) => !prev);
  }, []);

  const handleNewAnalysis = useCallback(() => {
    setLogData(null);
    setParsedLines([]);
    setWsUrl("");
    setAnalysisMode(null);
  }, []);

  const handleConnectToSocket = useCallback(() => {
    if (wsUrl.trim()) {
      setAnalysisMode("live");
    }
  }, [wsUrl]);

  const reportLabel = useMemo(() => {
    if (analysisMode === "live") return "Live stream";
    if (analysisMode === "upload") return "Uploaded log";
    return "Source intake";
  }, [analysisMode]);

  if (!isLoaded) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#f5f7f7] text-[#1d252c] dark:bg-[#0d1114] dark:text-[#f3f7f5]">
        <div className="h-9 w-9 animate-spin rounded-full border-2 border-[#d4dadd] border-t-[#247a7a]" />
      </div>
    );
  }

  const renderInitialSelection = () => (
    <motion.div
      key="source-selection"
      variants={containerVariants}
      initial="hidden"
      animate="visible"
      exit={{ opacity: 0, y: -12 }}
      className="space-y-6"
    >
      <motion.section variants={itemVariants} className="grid gap-5 xl:grid-cols-[minmax(0,1.2fr)_420px]">
        <div className="ops-panel overflow-hidden">
          <div className="grid min-h-[420px] lg:grid-cols-[minmax(0,1fr)_320px]">
            <div className="p-5 sm:p-7">
              <div className="flex flex-wrap items-center gap-2">
                <span className="status-pill status-pill-ok">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  Local analysis
                </span>
                <span className="status-pill">
                  <Lock className="h-3.5 w-3.5" />
                  Client-side parsing
                </span>
              </div>

              <div className="mt-8 max-w-3xl">
                <p className="eyebrow">HTTP Log Analyzer</p>
                <h1 className="mt-3 text-balance font-display text-4xl font-semibold leading-[1.04] tracking-normal text-[#172026] sm:text-5xl lg:text-6xl dark:text-[#f6faf8]">
                  Audit web traffic without leaving the console.
                </h1>
                <p className="mt-5 max-w-2xl text-base leading-7 text-[#65727c] dark:text-[#a6b3b8]">
                  Upload Nginx or Apache logs, or attach a live WebSocket stream for request volume,
                  response health, suspicious IPs, and attack patterns.
                </p>
              </div>

              <div className="mt-8 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                {operationalMarks.map((mark) => {
                  const Icon = mark.icon;
                  return (
                    <div key={mark.label} className="metric-strip">
                      <Icon className="h-4 w-4 text-[#247a7a]" />
                      <div>
                        <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#7a858d] dark:text-[#8f9ba2]">
                          {mark.label}
                        </p>
                        <p className="mt-1 text-sm font-semibold text-[#1f2a31] dark:text-[#edf4f1]">
                          {mark.value}
                        </p>
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="mt-8 flex flex-wrap items-center gap-3">
                {intakeOptions.map((option) => (
                  <div key={option.label} className="source-chip">
                    <img src={option.asset} alt="" className="h-5 w-5 object-contain" />
                    <span>{option.label}</span>
                  </div>
                ))}
              </div>
            </div>

            <div className="ledger-surface border-t border-[#dce3e1] bg-[#f8faf9] p-5 dark:border-[#283136] dark:bg-[#11181b] lg:border-l lg:border-t-0">
              <div className="mb-5 flex items-center justify-between">
                <div>
                  <p className="eyebrow">Live ledger</p>
                  <h2 className="mt-2 text-base font-semibold text-[#202a30] dark:text-[#f3f7f5]">
                    Request sample
                  </h2>
                </div>
                <Terminal className="h-5 w-5 text-[#247a7a]" />
              </div>
              <div className="log-ledger">
                {ledgerRows.map((row) => (
                  <div key={`${row.time}-${row.path}`} className={`ledger-row ledger-row-${row.tone}`}>
                    <span className="font-mono text-[11px] text-[#7b878e] dark:text-[#87949b]">{row.time}</span>
                    <span className="ledger-method">{row.method}</span>
                    <span className="min-w-0 truncate font-mono text-xs text-[#29343b] dark:text-[#dbe4e1]">
                      {row.path}
                    </span>
                    <span className="ledger-code">{row.code}</span>
                  </div>
                ))}
              </div>
              <div className="mt-5 border-t border-[#dce3e1] pt-5 dark:border-[#283136]">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-[#6a747b] dark:text-[#9aa7ad]">Detection model</span>
                  <span className="font-mono font-semibold text-[#247a7a]">active</span>
                </div>
                <div className="mt-3 h-2 overflow-hidden rounded-full bg-[#dce3e1] dark:bg-[#243037]">
                  <div className="h-full w-[72%] rounded-full bg-[#247a7a]" />
                </div>
              </div>
            </div>
          </div>
        </div>

        <div className="space-y-5">
          <div className="ops-panel p-5">
            <div className="mb-5 flex items-start justify-between gap-4">
              <div>
                <p className="eyebrow">Source A</p>
                <h2 className="mt-2 text-xl font-semibold text-[#1d252c] dark:text-[#f3f7f5]">
                  File or URL
                </h2>
              </div>
              <div className="icon-tile">
                <Upload className="h-5 w-5" />
              </div>
            </div>
            <LogUploader onLogParsed={handleLogParsed} />
          </div>

          <div className="ops-panel p-5">
            <div className="mb-5 flex items-start justify-between gap-4">
              <div>
                <p className="eyebrow">Source B</p>
                <h2 className="mt-2 text-xl font-semibold text-[#1d252c] dark:text-[#f3f7f5]">
                  Live monitoring
                </h2>
              </div>
              <div className="icon-tile">
                <Wifi className="h-5 w-5" />
              </div>
            </div>
            <div className="space-y-4">
              <div className="flex gap-2">
                <Input
                  type="url"
                  placeholder="ws://localhost:8080"
                  value={wsUrl}
                  onChange={(event) => setWsUrl(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter") {
                      handleConnectToSocket();
                    }
                  }}
                  className="h-11 rounded-lg border-[#cfd8d6] bg-white font-mono text-sm shadow-none focus-visible:ring-[#247a7a] dark:border-[#303a40] dark:bg-[#12191d]"
                />
                <Button
                  onClick={handleConnectToSocket}
                  disabled={!wsUrl.trim()}
                  className="h-11 rounded-lg bg-[#1f595c] px-4 text-white hover:bg-[#17484b]"
                >
                  Connect
                </Button>
              </div>
              <div className="flex items-start gap-3 rounded-lg border border-[#d8e0de] bg-[#f8faf9] p-3 text-xs leading-5 text-[#68757d] dark:border-[#2b363c] dark:bg-[#11191d] dark:text-[#9eaaaf]">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#b8742a]" />
                <p>
                  Use a WebSocket streamer that emits one access-log line per message.{" "}
                  <a
                    href="https://github.com/aldotobing/nginx-log-streamer"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="font-semibold text-[#1f595c] underline-offset-4 hover:underline dark:text-[#65c5bd]"
                  >
                    nginx-log-streamer
                  </a>
                </p>
              </div>
            </div>
          </div>
        </div>
      </motion.section>
    </motion.div>
  );

  const renderDashboard = () => {
    if (analysisMode === "live") {
      return (
        <motion.div
          key="live-dashboard"
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -16 }}
          transition={{ duration: 0.35 }}
          className="space-y-5"
        >
          <ReportHeader
            label="Live monitoring"
            title="Streaming access log"
            detail={wsUrl}
            countLabel="connection"
          />
          <LiveDashboard wsUrl={wsUrl} />
        </motion.div>
      );
    }

    if (analysisMode === "upload" && logData) {
      return (
        <motion.div
          key="upload-dashboard"
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -16 }}
          transition={{ duration: 0.35 }}
          className="space-y-5"
        >
          <ReportHeader
            label="Completed analysis"
            title="Parsed access log"
            detail={`${parsedLines.length.toLocaleString()} raw lines analyzed`}
            countLabel={`${logData.requestStats.totalRequests.toLocaleString()} requests`}
          />
          <Dashboard stats={logData} parsedLines={parsedLines} />
        </motion.div>
      );
    }

    return null;
  };

  return (
    <div className={isDarkMode ? "dark app-root" : "app-root"}>
      <div className="min-h-screen bg-[#f5f7f7] text-[#1d252c] transition-colors duration-300 dark:bg-[#0d1114] dark:text-[#f3f7f5]">
        <div className="flex min-h-screen">
          <aside className="hidden w-[272px] shrink-0 border-r border-[#d9e1df] bg-[#fbfcfb] px-4 py-5 dark:border-[#243036] dark:bg-[#101619] xl:flex xl:flex-col">
            <BrandBlock />
            <nav className="mt-8 space-y-1">
              <NavItem icon={Search} label="Analyze" active />
              <NavItem icon={Activity} label="Traffic" />
              <NavItem icon={ShieldCheck} label="Security" />
              <NavItem icon={Server} label="Sources" />
            </nav>
            <div className="mt-auto space-y-4">
              <div className="rounded-lg border border-[#dce3e1] bg-[#f6f8f8] p-4 dark:border-[#283238] dark:bg-[#131b1f]">
                <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.16em] text-[#718087] dark:text-[#8e9aa0]">
                  <Clock className="h-4 w-4" />
                  Session
                </div>
                <p className="mt-3 text-sm font-semibold text-[#1f2a31] dark:text-[#edf4f1]">{reportLabel}</p>
                <p className="mt-1 text-xs leading-5 text-[#69757c] dark:text-[#9aa7ad]">
                  {analysisMode ? "Analysis workspace active" : "Waiting for a source"}
                </p>
              </div>
              <a
                href="https://github.com/aldotobing"
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium text-[#5f6d75] transition-colors hover:bg-[#edf2f1] hover:text-[#1d252c] dark:text-[#97a4aa] dark:hover:bg-[#172126] dark:hover:text-[#f3f7f5]"
              >
                <Github className="h-4 w-4" />
                Aldo Tobing
              </a>
            </div>
          </aside>

          <div className="min-w-0 flex-1">
            <header className="sticky top-0 z-40 border-b border-[#d9e1df]/90 bg-[#f5f7f7]/92 backdrop-blur-xl dark:border-[#243036]/90 dark:bg-[#0d1114]/92">
              <div className="flex min-h-[72px] items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
                <div className="flex min-w-0 items-center gap-3 xl:hidden">
                  <BrandMark />
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-[#1d252c] dark:text-[#f3f7f5]">
                      HTTP Log Analyzer
                    </p>
                    <p className="text-xs text-[#6b777e] dark:text-[#93a0a6]">Operations console</p>
                  </div>
                </div>

                <div className="hidden min-w-0 xl:block">
                  <p className="eyebrow">Workspace</p>
                  <h2 className="mt-1 truncate text-lg font-semibold text-[#1d252c] dark:text-[#f3f7f5]">
                    {analysisMode ? "Analytics report" : "Source intake"}
                  </h2>
                </div>

                <div className="ml-auto flex items-center gap-2">
                  {analysisMode && (
                    <Button
                      onClick={handleNewAnalysis}
                      variant="outline"
                      className="h-10 rounded-lg border-[#cfd8d6] bg-white px-3 text-[#263238] hover:bg-[#eef3f2] dark:border-[#303b41] dark:bg-[#121a1f] dark:text-[#e6eeeb] dark:hover:bg-[#1a242a]"
                    >
                      <RotateCw className="h-4 w-4" />
                      <span className="hidden sm:inline">New analysis</span>
                    </Button>
                  )}
                  <DarkModeToggle isDarkMode={isDarkMode} toggleDarkMode={toggleDarkMode} />
                </div>
              </div>
            </header>

            <main className="px-4 py-5 sm:px-6 lg:px-8 lg:py-7">
              <AnimatePresence mode="wait">
                {analysisMode ? renderDashboard() : renderInitialSelection()}
              </AnimatePresence>
            </main>
          </div>
        </div>
      </div>
    </div>
  );
}

function BrandBlock() {
  return (
    <div className="flex items-center gap-3">
      <BrandMark />
      <div>
        <p className="text-sm font-semibold text-[#1d252c] dark:text-[#f3f7f5]">HTTP Log Analyzer</p>
        <p className="text-xs text-[#6b777e] dark:text-[#93a0a6]">Operations console</p>
      </div>
    </div>
  );
}

function BrandMark() {
  return (
    <div className="grid h-10 w-10 place-items-center rounded-lg border border-[#cfd8d6] bg-white text-[#1f595c] shadow-sm dark:border-[#303b41] dark:bg-[#121a1f] dark:text-[#65c5bd]">
      <BarChart3 className="h-5 w-5" />
    </div>
  );
}

function NavItem({
  icon: Icon,
  label,
  active,
}: {
  icon: typeof Activity;
  label: string;
  active?: boolean;
}) {
  return (
    <div
      className={`flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
        active
          ? "bg-[#e9f2f1] text-[#1f595c] dark:bg-[#162629] dark:text-[#65c5bd]"
          : "text-[#66747c] hover:bg-[#edf2f1] hover:text-[#1d252c] dark:text-[#92a0a6] dark:hover:bg-[#172126] dark:hover:text-[#f3f7f5]"
      }`}
    >
      <Icon className="h-4 w-4" />
      {label}
    </div>
  );
}

function ReportHeader({
  label,
  title,
  detail,
  countLabel,
}: {
  label: string;
  title: string;
  detail: string;
  countLabel: string;
}) {
  return (
    <div className="ops-panel px-5 py-4 sm:px-6">
      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div className="min-w-0">
          <p className="eyebrow">{label}</p>
          <div className="mt-2 flex flex-wrap items-center gap-3">
            <h1 className="text-2xl font-semibold tracking-normal text-[#172026] dark:text-[#f6faf8]">
              {title}
            </h1>
            <span className="status-pill status-pill-ok">
              <Activity className="h-3.5 w-3.5" />
              {countLabel}
            </span>
          </div>
          <p className="mt-2 truncate text-sm text-[#68757d] dark:text-[#9eaaaf]">{detail}</p>
        </div>
        <div className="grid min-w-[240px] grid-cols-2 gap-2">
          <div className="metric-strip">
            <Link className="h-4 w-4 text-[#247a7a]" />
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#7a858d] dark:text-[#8f9ba2]">
                Source
              </p>
              <p className="mt-1 text-sm font-semibold text-[#1f2a31] dark:text-[#edf4f1]">
                {label.includes("Live") ? "Socket" : "File"}
              </p>
            </div>
          </div>
          <div className="metric-strip">
            <CheckCircle2 className="h-4 w-4 text-[#247a7a]" />
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#7a858d] dark:text-[#8f9ba2]">
                State
              </p>
              <p className="mt-1 text-sm font-semibold text-[#1f2a31] dark:text-[#edf4f1]">Ready</p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
