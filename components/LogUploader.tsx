"use client";

import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { useDropzone } from "react-dropzone";
import {
  AlertCircle,
  CheckCircle2,
  FileUp,
  Globe,
  Loader2,
  Upload,
} from "lucide-react";
import { aggregateLogData } from "@/lib/log-aggregator";
import { classifyAttackBehavior } from "@/lib/behavior";
import type {
  ParseDiagnostics,
  ParsedLogLine,
  ParsedLogResult,
} from "@/lib/types";

interface LogUploaderProps {
  onLogParsed: (result: ParsedLogResult) => void;
}

type LogFormat = "nginx" | "apache";

interface DetectedFormat {
  format: LogFormat;
  label: string;
}

interface WorkerMessage {
  progress?: number;
  error?: string;
  parsedLines?: ParsedLogLine[];
  diagnostics?: ParseDiagnostics;
}

const METHODS = "GET|POST|PUT|DELETE|HEAD|OPTIONS|PATCH|TRACE|CONNECT";
const ISO_PREFIX = "(?:\\d{4}-\\d{2}-\\d{2}[T ]\\S+\\s+)?";

const NGINX_COMBINED_LINE = new RegExp(
  `^${ISO_PREFIX}\\S+ - \\S+ \\[[^\\]]+\\] "(?:${METHODS}) [^"]*" \\d{3} (?:\\d+|-) "[^"]*" "[^"]*"\\s*.*$`
);

const APACHE_LINE = new RegExp(
  `^${ISO_PREFIX}\\S+\\s+\\S+\\s+\\S+\\s+\\[[^\\]]+\\]\\s+"(?:${METHODS})\\s+[^"]*"\\s+\\d{3}\\s+(?:\\d+|-)`
);

function detectLogFormat(content: string): DetectedFormat | null {
  const sampleLines = content
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .slice(0, 25);

  let nginxMatches = 0;
  let apacheMatches = 0;

  for (const line of sampleLines) {
    if (NGINX_COMBINED_LINE.test(line)) nginxMatches++;
    if (APACHE_LINE.test(line)) apacheMatches++;
  }

  if (nginxMatches === 0 && apacheMatches === 0) return null;

  if (nginxMatches > 0 && nginxMatches >= apacheMatches) {
    return { format: "nginx", label: "HTTP access log" };
  }

  return { format: "apache", label: "HTTP access log" };
}

async function decompressGzip(data: ArrayBuffer): Promise<string> {
  if (typeof DecompressionStream === "undefined") {
    throw new Error(
      "Gzip files are not supported in this browser. Decompress the file or use a current browser."
    );
  }
  try {
    const stream = new Blob([data])
      .stream()
      .pipeThrough(new DecompressionStream("gzip"));
    return await new Response(stream).text();
  } catch {
    throw new Error("The gzip file could not be decompressed.");
  }
}

function isGzipFile(file: File): boolean {
  return (
    /\.gz$/i.test(file.name) ||
    file.type === "application/gzip" ||
    file.type === "application/x-gzip"
  );
}

async function readFileContent(file: File): Promise<string> {
  if (!isGzipFile(file)) return file.text();
  return decompressGzip(await file.arrayBuffer());
}

function formatSourceLabel(names: string[]): string {
  if (names.length === 1) return names[0] ?? "log file";
  const shown = names.slice(0, 2).join(", ");
  const extra = names.length > 2 ? ` +${names.length - 2} more` : "";
  return `${names.length} files: ${shown}${extra}`;
}

export function LogUploader({ onLogParsed }: LogUploaderProps) {
  const [activeTab, setActiveTab] = useState<"file" | "url">("file");
  const [isProcessing, setIsProcessing] = useState(false);
  const [stage, setStage] = useState<"idle" | "reading" | "parsing">("idle");
  const [progress, setProgress] = useState(0);
  const [detectedLogType, setDetectedLogType] = useState("");
  const [errorMessage, setErrorMessage] = useState("");
  const [url, setUrl] = useState("");

  const runIdRef = useRef(0);
  const workerRef = useRef<Worker | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    const runId = runIdRef;
    const worker = workerRef;
    const abort = abortRef;
    return () => {
      runId.current++;
      worker.current?.terminate();
      worker.current = null;
      abort.current?.abort();
      abort.current = null;
    };
  }, []);

  const resetRunState = useCallback(() => {
    workerRef.current?.terminate();
    workerRef.current = null;
    abortRef.current?.abort();
    abortRef.current = null;
    setIsProcessing(false);
    setStage("idle");
    setProgress(0);
    setDetectedLogType("");
  }, []);

  const startParsing = useCallback(
    (
      content: string,
      detected: DetectedFormat,
      sourceLabel: string,
      runId: number,
      sourceType: "file" | "url"
    ) => {
      const worker = new Worker(
        new URL("../workers/logParser.js", import.meta.url)
      );
      workerRef.current = worker;
      setDetectedLogType(detected.label);
      setStage("parsing");
      setProgress(0);

      worker.onmessage = (event: MessageEvent<WorkerMessage>) => {
        if (runIdRef.current !== runId || workerRef.current !== worker) return;
        const data = event.data;

        if (data.error) {
          worker.terminate();
          workerRef.current = null;
          setErrorMessage(data.error);
          setIsProcessing(false);
          setStage("idle");
          setDetectedLogType("");
          return;
        }

        if (typeof data.progress === "number") {
          setProgress(data.progress);
          return;
        }

        if (data.parsedLines) {
          setProgress(100);
          setIsProcessing(false);
          setStage("idle");
          worker.terminate();
          workerRef.current = null;
          const parsedLines = classifyAttackBehavior(data.parsedLines);
          const stats = aggregateLogData(parsedLines, {}, data.diagnostics);
          onLogParsed({
            stats,
            parsedLines,
            sourceLabel,
            sourceType,
            byteSize: new Blob([content]).size,
          });
        }
      };

      worker.onerror = () => {
        if (runIdRef.current !== runId || workerRef.current !== worker) return;
        worker.terminate();
        workerRef.current = null;
        setErrorMessage("The parser failed while processing this log.");
        setIsProcessing(false);
        setStage("idle");
        setDetectedLogType("");
      };

      worker.postMessage({ logContent: content, format: detected.format });
    },
    [onLogParsed]
  );

  const handleFiles = useCallback(
    (files: File[]) => {
      const selected = files.filter(Boolean);
      if (selected.length === 0) return;
      const runId = ++runIdRef.current;
      resetRunState();
      setErrorMessage("");
      setIsProcessing(true);
      setStage("reading");

      Promise.all(
        selected.map(async (file) => {
          try {
            return { name: file.name, content: await readFileContent(file) };
          } catch (error) {
            const reason =
              error instanceof Error ? error.message : "Unable to read file.";
            throw new Error(`${file.name}: ${reason}`);
          }
        })
      )
        .then((parts) => {
          if (runIdRef.current !== runId) return;
          const content = parts.map((part) => part.content).join("\n");

          if (!content.trim()) {
            setErrorMessage("The selected file is empty.");
            setIsProcessing(false);
            setStage("idle");
            return;
          }

          const detected = detectLogFormat(content);
          if (!detected) {
            setErrorMessage(
              "These files do not look like supported HTTP access logs."
            );
            setIsProcessing(false);
            setStage("idle");
            return;
          }

          startParsing(
            content,
            detected,
            formatSourceLabel(parts.map((part) => part.name)),
            runId,
            "file"
          );
        })
        .catch((error: unknown) => {
          if (runIdRef.current !== runId) return;
          setErrorMessage(
            error instanceof Error
              ? error.message
              : "Could not read the selected files."
          );
          setIsProcessing(false);
          setStage("idle");
        });
    },
    [resetRunState, startParsing]
  );

  const onDrop = useCallback(
    (acceptedFiles: File[]) => {
      if (acceptedFiles.length > 0) handleFiles(acceptedFiles);
    },
    [handleFiles]
  );

  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    onDrop,
    multiple: true,
    disabled: isProcessing,
  });

  const handleUrlSubmit = async (event: FormEvent) => {
    event.preventDefault();
    const trimmedUrl = url.trim();
    if (!trimmedUrl) {
      setErrorMessage("Enter a log file URL.");
      return;
    }

    const runId = ++runIdRef.current;
    resetRunState();
    setErrorMessage("");
    setIsProcessing(true);
    setStage("reading");

    const controller = new AbortController();
    abortRef.current = controller;

    try {
      const response = await fetch(trimmedUrl, { signal: controller.signal });
      if (runIdRef.current !== runId) return;

      if (!response.ok) {
        if (response.status === 404) {
          throw new Error("File not found at the specified URL.");
        }
        if (response.status === 403) {
          throw new Error("Access to the URL is forbidden.");
        }
        throw new Error(`Server responded with status ${response.status}.`);
      }

      const contentType = (
        response.headers.get("content-type") || ""
      ).toLowerCase();
      const urlPath = trimmedUrl.replace(/[?#].*$/, "");
      const isGzip =
        /\.gz$/i.test(urlPath) ||
        contentType.includes("gzip") ||
        contentType.includes("x-gzip");
      const content = isGzip
        ? await decompressGzip(await response.arrayBuffer())
        : await response.text();
      if (runIdRef.current !== runId) return;

      if (!content.trim()) {
        throw new Error("The fetched file is empty.");
      }

      const detected = detectLogFormat(content);
      if (!detected) {
        throw new Error(
          "Could not identify a supported HTTP access log at this URL."
        );
      }

      abortRef.current = null;
      startParsing(content, detected, trimmedUrl, runId, "url");
    } catch (error) {
      if (runIdRef.current !== runId) return;
      if (error instanceof DOMException && error.name === "AbortError") return;

      let message = "An unknown error occurred.";
      if (error instanceof Error) {
        message = error.message;
        if (
          error instanceof TypeError &&
          error.message.toLowerCase().includes("fetch")
        ) {
          message =
            "The file could not be fetched. Check the URL, network, and CORS policy.";
        }
      }

      setErrorMessage(message);
      setIsProcessing(false);
      setStage("idle");
      setDetectedLogType("");
    }
  };

  const progressState = (
    <ProgressState stage={stage} progress={progress} logType={detectedLogType} />
  );

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-1 rounded-lg bg-subtle p-1">
        <button
          type="button"
          onClick={() => setActiveTab("file")}
          className={`inline-flex h-9 items-center justify-center gap-2 rounded-md px-3 text-sm font-semibold transition-colors ${
            activeTab === "file"
              ? "bg-[var(--app-surface)] text-[var(--app-text)] shadow-sm"
              : "app-muted hover:text-[var(--app-text)]"
          }`}
        >
          <FileUp className="h-4 w-4" />
          File
        </button>
        <button
          type="button"
          onClick={() => setActiveTab("url")}
          className={`inline-flex h-9 items-center justify-center gap-2 rounded-md px-3 text-sm font-semibold transition-colors ${
            activeTab === "url"
              ? "bg-[var(--app-surface)] text-[var(--app-text)] shadow-sm"
              : "app-muted hover:text-[var(--app-text)]"
          }`}
        >
          <Globe className="h-4 w-4" />
          URL
        </button>
      </div>

      {errorMessage && (
        <div className="alert-error" role="alert">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <p>{errorMessage}</p>
        </div>
      )}

      {activeTab === "file" ? (
        <div
          {...getRootProps()}
          className={`flex min-h-[240px] sm:min-h-[292px] cursor-pointer flex-col items-center justify-center rounded-lg border border-dashed p-5 text-center transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--app-accent)] ${
            isDragActive
              ? "border-[var(--app-accent)] bg-subtle"
              : "border-[var(--app-border)] hover:bg-subtle"
          } ${isProcessing ? "cursor-default" : ""}`}
        >
          <input {...getInputProps()} />
          {isProcessing ? (
            progressState
          ) : (
            <>
              <div className="icon-tile h-11 w-11">
                <Upload className="h-5 w-5" />
              </div>
              <p className="mt-3 text-sm font-semibold">
                {isDragActive
                  ? "Drop the log files"
                  : "Drop log files or browse"}
              </p>
              <p className="mt-1 text-xs app-muted">
                .log, .txt, or .gz · multiple files supported
              </p>
            </>
          )}
        </div>
      ) : isProcessing ? (
        <div className="flex min-h-[240px] sm:min-h-[292px] items-center justify-center rounded-lg border border-[var(--app-border)] bg-subtle p-5">
          {progressState}
        </div>
      ) : (
        <form onSubmit={handleUrlSubmit} className="space-y-3">
          <div>
            <label
              htmlFor="log-url"
              className="text-xs font-semibold app-muted"
            >
              Log file URL
            </label>
            <input
              id="log-url"
              type="url"
              value={url}
              onChange={(event) => setUrl(event.target.value)}
              placeholder="https://example.com/access.log"
              className="input mt-1.5 font-mono"
              disabled={isProcessing}
            />
          </div>
          <button
            type="submit"
            className="btn btn-primary w-full"
            disabled={isProcessing || !url.trim()}
          >
            <Globe className="h-4 w-4" />
            Fetch and analyze
          </button>
          <p className="text-xs leading-5 app-muted">
            The server must allow cross-origin requests (CORS). Plain and
            gzip-compressed logs are supported.
          </p>
        </form>
      )}
    </div>
  );
}

function ProgressState({
  stage,
  progress,
  logType,
}: {
  stage: "idle" | "reading" | "parsing";
  progress: number;
  logType: string;
}) {
  if (stage === "reading") {
    return (
      <div className="flex flex-col items-center justify-center gap-3">
        <Loader2 className="h-5 w-5 animate-spin app-accent" />
        <p className="text-sm font-medium">Reading source...</p>
      </div>
    );
  }

  return (
    <div className="flex w-full flex-col items-center justify-center gap-3">
      {logType && (
        <span className="pill pill-ok">
          <CheckCircle2 className="h-3.5 w-3.5" />
          {logType}
        </span>
      )}
      <div className="flex items-center gap-2 text-sm font-medium">
        <Loader2 className="h-4 w-4 animate-spin app-accent" />
        Parsing log lines...
      </div>
      <div className="bar-track w-full max-w-sm">
        <div className="bar-fill" style={{ width: `${progress}%` }} />
      </div>
      <p className="font-mono text-xs app-muted">{progress}%</p>
    </div>
  );
}

export default LogUploader;
