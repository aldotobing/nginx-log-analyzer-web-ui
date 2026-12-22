"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type FormEvent,
} from "react";
import {
  Eye,
  EyeOff,
  Loader2,
  Trash2,
  Wifi,
  WifiOff,
  XCircle,
} from "lucide-react";
import { Dashboard } from "./Dashboard";
import { classifyAttackBehavior } from "@/lib/behavior";
import { aggregateLogData } from "@/lib/log-aggregator";
import { formatNumber } from "@/lib/format";
import type {
  LogData,
  ParsedLogLine,
  ParseDiagnostics,
} from "@/lib/types";

interface LiveDashboardProps {
  wsUrl: string;
}

type ConnectionStatus =
  | "connecting"
  | "connected"
  | "reconnecting"
  | "disconnected";

interface LiveWorkerMessage {
  parsedLine?: ParsedLogLine;
  error?: string;
  errorCode?: "blank" | "malformed" | "method";
  sample?: string;
}

const createEmptyDiagnostics = (): ParseDiagnostics => ({
  totalLines: 0,
  parsedLines: 0,
  malformedLines: 0,
  unsupportedMethodLines: 0,
  ignoredBlankLines: 0,
  sampleInvalidLines: [],
  droppedLines: 0,
});

export const LIVE_RETENTION_LINES = 50_000;
const MAX_RECONNECT_ATTEMPTS = 5;
const BASE_RECONNECT_DELAY = 2000;
const MAX_RECONNECT_DELAY = 30000;
const PING_INTERVAL = 30000;
const FLUSH_INTERVAL = 500;

export function LiveDashboard({ wsUrl: initialWsUrl }: LiveDashboardProps) {
  const [status, setStatus] = useState<ConnectionStatus>("connecting");
  const [activeUrl, setActiveUrl] = useState(initialWsUrl);
  const [inputUrl, setInputUrl] = useState(initialWsUrl);
  const [showUrl, setShowUrl] = useState(false);
  const [reconnectAttempt, setReconnectAttempt] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [logData, setLogData] = useState<LogData | null>(null);
  const [parsedLines, setParsedLines] = useState<ParsedLogLine[]>([]);

  const wsRef = useRef<WebSocket | null>(null);
  const workerRef = useRef<Worker | null>(null);
  const activeUrlRef = useRef(initialWsUrl);
  const linesRef = useRef<ParsedLogLine[]>([]);
  const pendingLinesRef = useRef<ParsedLogLine[]>([]);
  const diagnosticsRef = useRef<ParseDiagnostics>(createEmptyDiagnostics());
  const attemptRef = useRef(0);
  const pingIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const reconnectTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(
    null
  );
  const connectRef = useRef<(url: string, resetData?: boolean) => void>(
    () => undefined
  );

  const stopPing = useCallback(() => {
    if (pingIntervalRef.current) {
      clearInterval(pingIntervalRef.current);
      pingIntervalRef.current = null;
    }
  }, []);

  const startPing = useCallback(() => {
    stopPing();
    pingIntervalRef.current = setInterval(() => {
      if (wsRef.current?.readyState === WebSocket.OPEN) {
        try {
          wsRef.current.send(JSON.stringify({ type: "ping" }));
        } catch {
          // The close handler drives reconnection state.
        }
      }
    }, PING_INTERVAL);
  }, [stopPing]);

  const resetLiveData = useCallback(() => {
    linesRef.current = [];
    pendingLinesRef.current = [];
    diagnosticsRef.current = createEmptyDiagnostics();
    setParsedLines([]);
    setLogData(null);
  }, []);

  const connect = useCallback(
    (url: string, resetData = false) => {
      if (reconnectTimeoutRef.current) {
        clearTimeout(reconnectTimeoutRef.current);
        reconnectTimeoutRef.current = null;
      }
      stopPing();

      const previousWs = wsRef.current;
      wsRef.current = null;
      if (previousWs) {
        previousWs.onopen = null;
        previousWs.onmessage = null;
        previousWs.onerror = null;
        previousWs.onclose = null;
        try {
          previousWs.close(1000, "Switching connection");
        } catch {
          // Ignore close errors from an already closed socket.
        }
      }

      if (resetData) resetLiveData();

      const trimmedUrl = url.trim();
      activeUrlRef.current = trimmedUrl;
      setActiveUrl(trimmedUrl);

      if (!trimmedUrl) {
        setStatus("disconnected");
        setError("Enter a WebSocket URL to connect.");
        return;
      }

      let ws: WebSocket;
      try {
        ws = new WebSocket(trimmedUrl);
      } catch {
        setStatus("disconnected");
        setError(
          "Invalid WebSocket URL. Use an address starting with ws:// or wss://."
        );
        return;
      }

      wsRef.current = ws;
      if (attemptRef.current > 0) {
        setStatus("reconnecting");
        setError(
          `Reconnecting... (attempt ${attemptRef.current}/${MAX_RECONNECT_ATTEMPTS})`
        );
      } else {
        setStatus("connecting");
        setError(null);
      }

      ws.onopen = () => {
        if (wsRef.current !== ws) return;
        attemptRef.current = 0;
        setReconnectAttempt(0);
        setStatus("connected");
        setError(null);
        startPing();
      };

      ws.onmessage = (event) => {
        if (wsRef.current !== ws || typeof event.data !== "string") return;

        try {
          const message = JSON.parse(event.data) as { type?: string };
          if (message && message.type === "pong") return;
        } catch {
          // Not JSON, so treat the message as a raw access-log line.
        }

        workerRef.current?.postMessage({ line: event.data, format: "auto" });
      };

      ws.onerror = () => {
        if (wsRef.current !== ws) return;
        setError(
          "WebSocket connection error. Check the URL and server availability."
        );
      };

      ws.onclose = (event) => {
        if (wsRef.current !== ws) return;
        wsRef.current = null;
        stopPing();

        if (event.code === 1000) {
          setStatus("disconnected");
          setError("Connection closed by the server.");
          return;
        }

        const nextAttempt = attemptRef.current + 1;
        if (nextAttempt <= MAX_RECONNECT_ATTEMPTS) {
          attemptRef.current = nextAttempt;
          setReconnectAttempt(nextAttempt);
          const delay = Math.min(
            BASE_RECONNECT_DELAY * 2 ** (nextAttempt - 1),
            MAX_RECONNECT_DELAY
          );
          setStatus("reconnecting");
          setError(
            `Connection lost. Reconnecting in ${Math.round(delay / 1000)}s (attempt ${nextAttempt}/${MAX_RECONNECT_ATTEMPTS})...`
          );
          reconnectTimeoutRef.current = setTimeout(() => {
            reconnectTimeoutRef.current = null;
            connectRef.current(activeUrlRef.current, false);
          }, delay);
        } else {
          setStatus("disconnected");
          setError(
            `Connection lost. Could not reconnect after ${MAX_RECONNECT_ATTEMPTS} attempts. Check the server URL and network, then reconnect.`
          );
        }
      };
    },
    [resetLiveData, startPing, stopPing]
  );

  useEffect(() => {
    connectRef.current = connect;
  }, [connect]);

  useEffect(() => {
    const worker = new Worker(
      new URL("../workers/singleLineParser.js", import.meta.url)
    );
    workerRef.current = worker;

    worker.onmessage = (event: MessageEvent<LiveWorkerMessage>) => {
      if (workerRef.current !== worker) return;
      const data = event.data;
      if (data.parsedLine) {
        pendingLinesRef.current.push(data.parsedLine);
        diagnosticsRef.current.parsedLines++;
        diagnosticsRef.current.totalLines++;
        return;
      }
      if (!data.error) return;

      const diagnostics = diagnosticsRef.current;
      if (data.errorCode === "blank") {
        diagnostics.ignoredBlankLines++;
      } else if (data.errorCode === "method") {
        diagnostics.unsupportedMethodLines++;
        diagnostics.totalLines++;
        if (
          data.sample &&
          diagnostics.sampleInvalidLines.length < 5
        ) {
          diagnostics.sampleInvalidLines.push(data.sample);
        }
      } else {
        diagnostics.malformedLines++;
        diagnostics.totalLines++;
        if (
          data.sample &&
          diagnostics.sampleInvalidLines.length < 5
        ) {
          diagnostics.sampleInvalidLines.push(data.sample);
        }
      }
    };

    return () => {
      if (workerRef.current === worker) workerRef.current = null;
      worker.terminate();
    };
  }, []);

  useEffect(() => {
    const flush = () => {
      if (pendingLinesRef.current.length === 0) return;
      const nextLines = pendingLinesRef.current;
      pendingLinesRef.current = [];
      let snapshot = [...linesRef.current, ...nextLines];
      if (snapshot.length > LIVE_RETENTION_LINES) {
        const dropped = snapshot.length - LIVE_RETENTION_LINES;
        snapshot = snapshot.slice(dropped);
        diagnosticsRef.current.droppedLines =
          (diagnosticsRef.current.droppedLines ?? 0) + dropped;
      }
      const classified = classifyAttackBehavior(snapshot);
      linesRef.current = classified;
      setParsedLines(classified);
      const diagnostics: ParseDiagnostics = {
        ...diagnosticsRef.current,
        sampleInvalidLines: [...diagnosticsRef.current.sampleInvalidLines],
      };
      setLogData(aggregateLogData(classified, {}, diagnostics));
    };

    const interval = setInterval(flush, FLUSH_INTERVAL);
    return () => clearInterval(interval);
  }, []);

  useEffect(() => {
    attemptRef.current = 0;
    const connectTimer = setTimeout(() => connect(initialWsUrl, true), 0);

    return () => {
      clearTimeout(connectTimer);
      if (reconnectTimeoutRef.current) {
        clearTimeout(reconnectTimeoutRef.current);
        reconnectTimeoutRef.current = null;
      }
      stopPing();
      const ws = wsRef.current;
      wsRef.current = null;
      if (ws) {
        ws.onopen = null;
        ws.onmessage = null;
        ws.onerror = null;
        ws.onclose = null;
        try {
          ws.close(1000, "Leaving live monitor");
        } catch {
          // Ignore close errors during cleanup.
        }
      }
    };
  }, [initialWsUrl, connect, stopPing]);

  const handleConnectSubmit = (event: FormEvent) => {
    event.preventDefault();
    const trimmedUrl = inputUrl.trim();
    if (!trimmedUrl) {
      setError("Enter a WebSocket URL to connect.");
      return;
    }

    attemptRef.current = 0;
    setReconnectAttempt(0);
    const isNewUrl = trimmedUrl !== activeUrlRef.current;
    connect(trimmedUrl, isNewUrl);
  };

  const handleDisconnect = () => {
    if (reconnectTimeoutRef.current) {
      clearTimeout(reconnectTimeoutRef.current);
      reconnectTimeoutRef.current = null;
    }
    stopPing();
    attemptRef.current = 0;
    setReconnectAttempt(0);

    const ws = wsRef.current;
    wsRef.current = null;
    if (ws) {
      ws.onopen = null;
      ws.onmessage = null;
      ws.onerror = null;
      ws.onclose = null;
      try {
        ws.close(1000, "User disconnected");
      } catch {
        // Ignore close errors from an already closed socket.
      }
    }

    setInputUrl(activeUrlRef.current);
    setStatus("disconnected");
    setError(null);
  };

  const isActive =
    status === "connected" ||
    status === "connecting" ||
    status === "reconnecting";
  const droppedLines = logData?.parseDiagnostics.droppedLines ?? 0;

  const statusTitle =
    status === "connected"
      ? "Live connection"
      : status === "connecting"
        ? "Connecting..."
        : status === "reconnecting"
          ? "Reconnecting..."
          : "Disconnected";

  const statusDotClass =
    status === "connected"
      ? "bg-[var(--app-accent)]"
      : status === "disconnected"
        ? "bg-[var(--app-danger)]"
        : "bg-[var(--app-warn)]";

  return (
    <div className="space-y-4">
      <section className="panel px-4 py-3">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex min-w-0 items-center gap-3">
            <span
              className={`h-2.5 w-2.5 shrink-0 rounded-full ${statusDotClass}`}
              aria-hidden="true"
            />
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-sm font-semibold">{statusTitle}</h2>
                {status === "connected" && (
                  <span className="pill pill-ok">Streaming</span>
                )}
              </div>
              {activeUrl && (
                <div className="mt-1 flex items-center gap-1.5 text-xs app-muted">
                  <span
                    className="truncate font-mono"
                    title={showUrl ? activeUrl : undefined}
                  >
                    {showUrl ? activeUrl : "endpoint hidden"}
                  </span>
                  <button
                    type="button"
                    onClick={() => setShowUrl((prev) => !prev)}
                    className="shrink-0 rounded p-0.5 hover:text-[var(--app-text)]"
                    aria-label={showUrl ? "Hide endpoint URL" : "Show endpoint URL"}
                    title={showUrl ? "Hide URL" : "Show URL"}
                  >
                    {showUrl ? (
                      <EyeOff className="h-3.5 w-3.5" />
                    ) : (
                      <Eye className="h-3.5 w-3.5" />
                    )}
                  </button>
                </div>
              )}
              {status === "reconnecting" && (
                <p className="mt-1 text-xs text-warn">
                  Attempt {reconnectAttempt}/{MAX_RECONNECT_ATTEMPTS}
                </p>
              )}
            </div>
          </div>

          {isActive && (
            <button
              type="button"
              className="btn btn-sm btn-danger shrink-0 self-start sm:self-auto"
              onClick={handleDisconnect}
            >
              Disconnect
            </button>
          )}
        </div>

        {status === "disconnected" && (
          <form
            onSubmit={handleConnectSubmit}
            className="mt-3 flex flex-col gap-2 border-t border-[var(--app-border)] pt-3 sm:flex-row"
          >
            <label htmlFor="live-ws-url" className="sr-only">
              WebSocket URL
            </label>
            <input
              id="live-ws-url"
              type="text"
              value={inputUrl}
              onChange={(event) => setInputUrl(event.target.value)}
              placeholder="ws://localhost:1234"
              className="input flex-1 font-mono"
            />
            <button
              type="submit"
              className="btn btn-primary shrink-0"
              disabled={!inputUrl.trim()}
            >
              <Wifi className="h-4 w-4" />
              Reconnect
            </button>
          </form>
        )}

        {(parsedLines.length > 0 || droppedLines > 0) && (
          <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-[var(--app-border)] pt-3">
            <span className="pill">
              {formatNumber(parsedLines.length)} /{" "}
              {formatNumber(LIVE_RETENTION_LINES)} lines retained
            </span>
            {droppedLines > 0 && (
              <span className="pill pill-warn">
                {formatNumber(droppedLines)} older lines aged out
              </span>
            )}
            <button
              type="button"
              className="btn btn-sm ml-auto"
              onClick={resetLiveData}
            >
              <Trash2 className="h-3.5 w-3.5" />
              Clear buffer
            </button>
          </div>
        )}
      </section>

      {error && (
        <div className="alert-error" role="alert">
          <XCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <p>{error}</p>
        </div>
      )}

      {logData && parsedLines.length > 0 ? (
        <Dashboard
          stats={logData}
          parsedLines={parsedLines}
          sourceLabel={`Live stream (${activeUrl})`}
        />
      ) : (
        <div className="panel flex min-h-[200px] flex-col items-center justify-center gap-3 p-6 text-center">
          {isActive ? (
            <Loader2 className="h-5 w-5 animate-spin app-accent" />
          ) : (
            <WifiOff className="h-5 w-5 app-muted" />
          )}
          <div>
            <p className="text-sm font-medium">
              {isActive
                ? "Waiting for log data..."
                : "No log lines received."}
            </p>
            <p className="mt-1 text-xs leading-5 app-muted">
              The stream should send one HTTP access-log line per WebSocket
              message.
            </p>
          </div>
        </div>
      )}
    </div>
  );
}

export default LiveDashboard;
