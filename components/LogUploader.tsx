import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { useDropzone } from "react-dropzone";
import { AnimatePresence, motion } from "framer-motion";
import {
  AlertCircle,
  CheckCircle2,
  FileText,
  FileUp,
  Globe,
  Loader2,
  Upload,
} from "lucide-react";
import { LogData } from "./LiveDashboard";

interface LogUploaderProps {
  onLogParsed: (data: { stats: LogData; parsedLines: any[] }) => void;
}

export function LogUploader({ onLogParsed }: LogUploaderProps) {
  const [activeTab, setActiveTab] = useState<"file" | "url">("file");
  const [isProcessing, setIsProcessing] = useState(false);
  const [isDetermining, setIsDetermining] = useState(false);
  const [progress, setProgress] = useState(0);
  const [errorMessage, setErrorMessage] = useState("");
  const [isDragging, setIsDragging] = useState(false);
  const [url, setUrl] = useState("");
  const [detectedLogType, setDetectedLogType] = useState("");
  const errorRef = useRef<HTMLDivElement>(null);

  const optionalPrefix = "(?:\\d{4}-\\d{2}-\\d{2}[T ]\\S+\\s+)?";
  const nginxRegex = new RegExp(
    `^${optionalPrefix}\\S+\\s+\\S+\\s+\\S+\\s+\\[[^\\]]+\\]\\s+"(?:GET|POST|PUT|DELETE|HEAD|OPTIONS|PATCH|TRACE|CONNECT)\\s+[^"]*"\\s+\\d{3}\\s+(?:\\d+|-)\\s+"[^"]*"\\s+"[^"]*"`
  );
  const apacheRegex = new RegExp(
    `^${optionalPrefix}\\S+\\s+\\S+\\s+\\S+\\s+\\[[^\\]]+\\]\\s+"(?:GET|POST|PUT|DELETE|HEAD|OPTIONS|PATCH|TRACE|CONNECT)\\s+([^\\s"]+)[^"]*"\\s+(\\d{3})\\s+(\\d+|-)`
  );

  const determineLogType = (content: string | ArrayBuffer | null): string | null => {
    if (!content) return null;

    const lines = content.toString().split("\n");
    const sampleLines = lines.filter((line) => line.trim()).slice(0, 5);
    let countNginx = 0;
    let countApache = 0;

    sampleLines.forEach((line) => {
      if (nginxRegex.test(line)) countNginx++;
      if (apacheRegex.test(line)) countApache++;
    });

    if (countNginx === 0 && countApache === 0) return null;

    return countNginx >= countApache ? "Detected Nginx log" : "Detected Apache log";
  };

  const processLogFile = (content: string | ArrayBuffer | null, format: string) => {
    const worker = new Worker(new URL("../workers/logParser.js", import.meta.url));

    worker.onmessage = (event) => {
      if (event.data.error) {
        setErrorMessage(event.data.error);
        setIsProcessing(false);
        setDetectedLogType("");
      } else if (event.data.progress) {
        setProgress(event.data.progress);
      } else {
        setProgress(100);
        setTimeout(() => {
          onLogParsed(event.data);
          setIsProcessing(false);
          setDetectedLogType("");
        }, 900);
      }
    };

    worker.postMessage({ logContent: content, format });
  };

  const onDrop = useCallback(
    (acceptedFiles: File[]) => {
      const file = acceptedFiles[0];
      if (!file) return;

      const reader = new FileReader();
      reader.onload = (event) => {
        if (!event.target) return;

        const content = event.target.result;
        setIsDetermining(true);
        setProgress(0);
        setErrorMessage("");

        setTimeout(() => {
          const logTypeDetected = determineLogType(content);
          if (!logTypeDetected) {
            setErrorMessage(
              "This file does not look like a valid Nginx or Apache access log."
            );
            setIsDetermining(false);
            return;
          }

          setDetectedLogType(logTypeDetected);
          setTimeout(() => {
            setIsDetermining(false);
            setIsProcessing(true);
            processLogFile(
              content,
              logTypeDetected.includes("Nginx") ? "nginx" : "apache"
            );
          }, 850);
        }, 650);
      };
      reader.readAsText(file);
    },
    [onLogParsed]
  );

  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    onDrop,
    accept: {
      "text/plain": [".log", ".txt"],
    },
    onDragEnter: () => setIsDragging(true),
    onDragLeave: () => setIsDragging(false),
    onDropAccepted: () => setIsDragging(false),
  });

  const handleUrlSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (!url.trim()) {
      setErrorMessage("Enter a valid URL.");
      return;
    }

    setErrorMessage("");
    setProgress(0);
    setIsProcessing(false);
    setDetectedLogType("");
    setIsDetermining(true);

    try {
      const response = await fetch(url);
      if (!response.ok) {
        if (response.status === 404) throw new Error("File not found at the specified URL.");
        if (response.status === 403) throw new Error("Access to the URL is forbidden.");
        throw new Error(`Server responded with status ${response.status}.`);
      }

      const content = await response.text();
      if (!content.trim()) throw new Error("The fetched file is empty.");

      const logTypeDetected = determineLogType(content);
      if (!logTypeDetected) {
        throw new Error("Could not identify a valid Nginx or Apache access log.");
      }

      setDetectedLogType(logTypeDetected);
      setTimeout(() => {
        setIsDetermining(false);
        setIsProcessing(true);
        processLogFile(
          content,
          logTypeDetected.includes("Nginx") ? "nginx" : "apache"
        );
      }, 850);
    } catch (error) {
      let message = "An unknown error occurred.";
      if (error instanceof Error) message = error.message;
      if (error instanceof TypeError && error.message.includes("Failed to fetch")) {
        message = "The file could not be fetched. Check the URL, network, and CORS policy.";
      }

      setErrorMessage(message);
      setIsDetermining(false);
      setIsProcessing(false);
    }
  };

  useEffect(() => {
    if (errorMessage && errorRef.current) {
      errorRef.current.scrollIntoView({ behavior: "smooth", block: "center" });
    }
  }, [errorMessage]);

  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.28 }}
      className="space-y-5"
    >
      <div className="grid grid-cols-2 gap-1 rounded-lg border border-[#d8e0de] bg-[#eef3f2] p-1 dark:border-[#2b363c] dark:bg-[#172126]">
        <button
          type="button"
          onClick={() => setActiveTab("file")}
          className={`inline-flex h-10 items-center justify-center gap-2 rounded-md px-3 text-sm font-semibold transition-colors ${
            activeTab === "file"
              ? "bg-white text-[#1f595c] shadow-sm dark:bg-[#11191d] dark:text-[#65c5bd]"
              : "text-[#68757d] hover:text-[#1d252c] dark:text-[#9eaaaf] dark:hover:text-[#f3f7f5]"
          }`}
        >
          <FileUp className="h-4 w-4" />
          File
        </button>

        <button
          type="button"
          onClick={() => setActiveTab("url")}
          className={`inline-flex h-10 items-center justify-center gap-2 rounded-md px-3 text-sm font-semibold transition-colors ${
            activeTab === "url"
              ? "bg-white text-[#1f595c] shadow-sm dark:bg-[#11191d] dark:text-[#65c5bd]"
              : "text-[#68757d] hover:text-[#1d252c] dark:text-[#9eaaaf] dark:hover:text-[#f3f7f5]"
          }`}
        >
          <Globe className="h-4 w-4" />
          URL
        </button>
      </div>

      <AnimatePresence>
        {errorMessage && (
          <motion.div
            ref={errorRef}
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            className="rounded-lg border border-[#f0c7c7] bg-[#fff6f6] p-3 dark:border-[#5a2b2f] dark:bg-[#211316]"
          >
            <div className="flex items-start gap-2">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#bb4545] dark:text-[#df6969]" />
              <div>
                <p className="text-sm font-semibold text-[#8f2f32] dark:text-[#ffb4b4]">
                  Failed to load source
                </p>
                <p className="mt-1 text-sm leading-5 text-[#9b4548] dark:text-[#e69a9a]">
                  {errorMessage}
                </p>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence mode="wait">
        {activeTab === "file" ? (
          <motion.div
            key="file-upload"
            initial={{ opacity: 0, x: -10 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: 10 }}
            transition={{ duration: 0.22 }}
          >
            <div
              {...getRootProps()}
              className={`relative min-h-[224px] cursor-pointer overflow-hidden rounded-lg border border-dashed p-6 text-center transition-colors ${
                isDragging
                  ? "border-[#247a7a] bg-[#e7f4f2] dark:border-[#65c5bd] dark:bg-[#15282a]"
                  : "border-[#c9d4d2] bg-[#fbfcfb] hover:border-[#247a7a] hover:bg-[#f5f9f8] dark:border-[#303b41] dark:bg-[#11191d] dark:hover:border-[#65c5bd] dark:hover:bg-[#142024]"
              }`}
            >
              <input {...getInputProps()} />
              <div className="absolute inset-y-0 left-0 w-1 bg-[#247a7a]" />

              {isDetermining ? (
                <DeterminingState logType={detectedLogType} />
              ) : isProcessing ? (
                <ProcessingState progress={progress} logType={detectedLogType} />
              ) : (
                <UploadState isDragActive={isDragActive} isDragging={isDragging} />
              )}
            </div>
          </motion.div>
        ) : (
          <motion.form
            key="url-input"
            initial={{ opacity: 0, x: 10 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -10 }}
            transition={{ duration: 0.22 }}
            onSubmit={handleUrlSubmit}
            className="rounded-lg border border-[#d8e0de] bg-[#fbfcfb] p-4 dark:border-[#2b363c] dark:bg-[#11191d]"
          >
            {isDetermining ? (
              <DeterminingState logType={detectedLogType} />
            ) : isProcessing ? (
              <ProcessingState progress={progress} logType={detectedLogType} />
            ) : (
              <div className="space-y-3">
                <label className="text-sm font-semibold text-[#263238] dark:text-[#e6eeeb]">
                  Log file URL
                </label>
                <div className="relative">
                  <input
                    type="url"
                    value={url}
                    onChange={(event) => setUrl(event.target.value)}
                    placeholder="https://example.com/access.log"
                    className="h-11 w-full rounded-lg border border-[#cfd8d6] bg-white px-3 pr-10 font-mono text-sm text-[#1d252c] outline-none transition focus:border-[#247a7a] focus:ring-2 focus:ring-[#247a7a]/20 dark:border-[#303a40] dark:bg-[#12191d] dark:text-[#f3f7f5]"
                  />
                  <Globe className="absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#77848b] dark:text-[#87949b]" />
                </div>
                <button
                  type="submit"
                  className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-[#1f595c] px-4 text-sm font-semibold text-white transition hover:bg-[#17484b] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#247a7a] focus-visible:ring-offset-2 focus-visible:ring-offset-white dark:bg-[#2f9993] dark:text-[#071012] dark:hover:bg-[#65c5bd] dark:focus-visible:ring-offset-[#11191d]"
                >
                  Fetch and analyze
                </button>
              </div>
            )}
          </motion.form>
        )}
      </AnimatePresence>
    </motion.div>
  );
}

function ProcessingState({
  progress,
  logType,
}: {
  progress: number;
  logType?: string;
}) {
  const [message, setMessage] = useState("Preparing parser...");

  useEffect(() => {
    if (progress === 100) {
      setMessage("Finalizing report...");
      return;
    }

    const processingMessages = [
      "Reading access log lines...",
      "Extracting request fields...",
      "Grouping traffic patterns...",
      "Scanning for attack signatures...",
      "Preparing charts...",
    ];

    let messageIndex = 0;
    const interval = setInterval(() => {
      messageIndex = (messageIndex + 1) % processingMessages.length;
      setMessage(processingMessages[messageIndex]);
    }, 1000);

    return () => clearInterval(interval);
  }, [progress]);

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      className="relative z-10 flex min-h-[172px] flex-col items-center justify-center space-y-5"
    >
      {logType && (
        <span className="status-pill status-pill-ok">
          <CheckCircle2 className="h-3.5 w-3.5" />
          {logType}
        </span>
      )}
      <div className="flex items-center justify-center gap-3">
        <Loader2 className="h-5 w-5 animate-spin text-[#247a7a] dark:text-[#65c5bd]" />
        <p className="text-sm font-semibold text-[#263238] dark:text-[#e6eeeb]">{message}</p>
      </div>
      <div className="h-2 w-full max-w-md overflow-hidden rounded-full bg-[#dce3e1] dark:bg-[#243037]">
        <motion.div
          className="h-full rounded-full bg-[#247a7a] dark:bg-[#65c5bd]"
          initial={{ width: "0%" }}
          animate={{ width: `${progress}%` }}
          transition={{ duration: 0.25 }}
        />
      </div>
      <p className="font-mono text-xs text-[#68757d] dark:text-[#9eaaaf]">
        {progress}% complete
      </p>
    </motion.div>
  );
}

function UploadState({
  isDragActive,
  isDragging,
}: {
  isDragActive: boolean;
  isDragging: boolean;
}) {
  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      className="relative z-10 flex min-h-[172px] flex-col items-center justify-center space-y-4"
    >
      <motion.div
        animate={isDragging ? { y: 8, scale: 0.96 } : { y: 0, scale: 1 }}
        transition={{ duration: 0.18 }}
        className="grid h-12 w-12 place-items-center rounded-lg border border-[#d8e0de] bg-white text-[#247a7a] shadow-sm dark:border-[#2b363c] dark:bg-[#12191d] dark:text-[#65c5bd]"
      >
        <Upload className="h-5 w-5" />
      </motion.div>

      <div className="space-y-2">
        <p className="text-sm font-semibold text-[#263238] dark:text-[#e6eeeb]">
          {isDragActive ? "Drop the log file" : "Drop a log file or browse"}
        </p>
        <div className="flex items-center justify-center gap-2 text-xs text-[#68757d] dark:text-[#9eaaaf]">
          <FileText className="h-4 w-4" />
          <span>.log and .txt</span>
        </div>
      </div>
    </motion.div>
  );
}

function DeterminingState({ logType }: { logType: string }) {
  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      className="relative z-10 flex min-h-[172px] flex-col items-center justify-center space-y-5"
    >
      <div className="flex items-center justify-center gap-3">
        <Loader2 className="h-5 w-5 animate-spin text-[#247a7a] dark:text-[#65c5bd]" />
        <p className="text-sm font-semibold text-[#263238] dark:text-[#e6eeeb]">
          Identifying log format...
        </p>
      </div>
      {logType && (
        <motion.div
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          className="status-pill status-pill-ok"
        >
          <CheckCircle2 className="h-3.5 w-3.5" />
          {logType}
        </motion.div>
      )}
    </motion.div>
  );
}
