import type {
  ParseDiagnostics,
  ParsedLogLine,
  ParsedLogResult,
} from "./types";

export type HistorySourceType = "file" | "url";

export interface HistoryMeta {
  id: string;
  createdAt: number;
  sourceLabel: string;
  sourceType: HistorySourceType;
  totalRequests: number;
  uniqueIPs: number;
  totalAttackAttempts: number;
  suspiciousIps: number;
  parsedLineCount: number;
  timeRange: { startMs: number; endMs: number } | null;
  byteSize: number;
}

export interface HistoryEntry extends HistoryMeta {
  parsedLines: ParsedLogLine[];
  diagnostics: ParseDiagnostics;
}

interface HistoryPayload {
  id: string;
  parsedLines: ParsedLogLine[];
  diagnostics: ParseDiagnostics;
}

const DB_NAME = "http-log-analyzer-history";
const DB_VERSION = 1;
const META_STORE = "analyses";
const PAYLOAD_STORE = "payloads";
export const MAX_HISTORY_ENTRIES = 12;

function getIndexedDb(): IDBFactory {
  if (typeof indexedDB === "undefined") {
    throw new Error("Browser history storage is not available.");
  }
  return indexedDB;
}

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    let request: IDBOpenDBRequest;
    try {
      request = getIndexedDb().open(DB_NAME, DB_VERSION);
    } catch (error) {
      reject(error);
      return;
    }

    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(META_STORE)) {
        const store = db.createObjectStore(META_STORE, { keyPath: "id" });
        store.createIndex("createdAt", "createdAt");
      }
      if (!db.objectStoreNames.contains(PAYLOAD_STORE)) {
        db.createObjectStore(PAYLOAD_STORE, { keyPath: "id" });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () =>
      reject(request.error ?? new Error("Could not open history storage."));
    request.onblocked = () =>
      reject(new Error("History storage is blocked by another tab."));
  });
}

function requestToPromise<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () =>
      reject(request.error ?? new Error("History storage request failed."));
  });
}

function transactionDone(transaction: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    transaction.oncomplete = () => resolve();
    transaction.onerror = () =>
      reject(
        transaction.error ?? new Error("History storage transaction failed.")
      );
    transaction.onabort = () =>
      reject(transaction.error ?? new Error("History storage was aborted."));
  });
}

function toMeta(entry: HistoryEntry): HistoryMeta {
  return {
    id: entry.id,
    createdAt: entry.createdAt,
    sourceLabel: entry.sourceLabel,
    sourceType: entry.sourceType,
    totalRequests: entry.totalRequests,
    uniqueIPs: entry.uniqueIPs,
    totalAttackAttempts: entry.totalAttackAttempts,
    suspiciousIps: entry.suspiciousIps,
    parsedLineCount: entry.parsedLineCount,
    timeRange: entry.timeRange,
    byteSize: entry.byteSize,
  };
}

function isQuotaError(error: unknown): boolean {
  if (!(error instanceof Error)) return false;
  return (
    error.name === "QuotaExceededError" ||
    error.name === "NS_ERROR_DOM_QUOTA_REACHED" ||
    /quota/i.test(error.message)
  );
}

async function getAllMeta(db: IDBDatabase): Promise<HistoryMeta[]> {
  const transaction = db.transaction(META_STORE, "readonly");
  const entries = await requestToPromise(
    transaction.objectStore(META_STORE).getAll() as IDBRequest<HistoryMeta[]>
  );
  return entries.sort((a, b) => b.createdAt - a.createdAt);
}

async function writeEntry(
  db: IDBDatabase,
  entry: HistoryEntry,
  keepCount: number
): Promise<void> {
  const existing = await getAllMeta(db);
  const overflow = existing
    .filter((item) => item.id !== entry.id)
    .slice(Math.max(0, keepCount - 1));

  const transaction = db.transaction(
    [META_STORE, PAYLOAD_STORE],
    "readwrite"
  );
  const metaStore = transaction.objectStore(META_STORE);
  const payloadStore = transaction.objectStore(PAYLOAD_STORE);

  metaStore.put(toMeta(entry));
  payloadStore.put({
    id: entry.id,
    parsedLines: entry.parsedLines,
    diagnostics: entry.diagnostics,
  } satisfies HistoryPayload);

  for (const item of overflow) {
    metaStore.delete(item.id);
    payloadStore.delete(item.id);
  }

  await transactionDone(transaction);
}

export function createHistoryId(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return crypto.randomUUID();
  }
  return `h_${Date.now().toString(36)}_${Math.random()
    .toString(36)
    .slice(2, 10)}`;
}

export function createHistoryEntry(
  result: ParsedLogResult,
  options: {
    id: string;
    createdAt: number;
    sourceType: HistorySourceType;
  }
): HistoryEntry {
  const stats = result.stats;
  return {
    id: options.id,
    createdAt: options.createdAt,
    sourceLabel: result.sourceLabel?.trim() || "Uploaded log",
    sourceType: result.sourceType ?? options.sourceType,
    totalRequests: stats.requestStats.totalRequests,
    uniqueIPs: stats.requestStats.uniqueIPs,
    totalAttackAttempts: stats.requestStats.totalAttackAttempts,
    suspiciousIps: Object.keys(stats.suspiciousIps).length,
    parsedLineCount: result.parsedLines.length,
    timeRange: stats.timeRange,
    byteSize: result.byteSize ?? 0,
    parsedLines: result.parsedLines,
    diagnostics: stats.parseDiagnostics,
  };
}

export async function listHistory(): Promise<HistoryMeta[]> {
  const db = await openDatabase();
  try {
    return await getAllMeta(db);
  } finally {
    db.close();
  }
}

export async function saveHistoryEntry(
  entry: HistoryEntry
): Promise<HistoryMeta> {
  const db = await openDatabase();
  try {
    try {
      await writeEntry(db, entry, MAX_HISTORY_ENTRIES);
    } catch (error) {
      if (!isQuotaError(error)) throw error;
      await writeEntry(db, entry, 1);
    }
    return toMeta(entry);
  } finally {
    db.close();
  }
}

export async function getHistoryEntry(
  id: string
): Promise<HistoryEntry | null> {
  const db = await openDatabase();
  try {
    const transaction = db.transaction(
      [META_STORE, PAYLOAD_STORE],
      "readonly"
    );
    const [meta, payload] = await Promise.all([
      requestToPromise(
        transaction.objectStore(META_STORE).get(id) as IDBRequest<
          HistoryMeta | undefined
        >
      ),
      requestToPromise(
        transaction.objectStore(PAYLOAD_STORE).get(id) as IDBRequest<
          HistoryPayload | undefined
        >
      ),
    ]);
    if (!meta || !payload) return null;
    return {
      ...meta,
      parsedLines: payload.parsedLines,
      diagnostics: payload.diagnostics,
    };
  } finally {
    db.close();
  }
}

export async function deleteHistoryEntry(id: string): Promise<void> {
  const db = await openDatabase();
  try {
    const transaction = db.transaction(
      [META_STORE, PAYLOAD_STORE],
      "readwrite"
    );
    transaction.objectStore(META_STORE).delete(id);
    transaction.objectStore(PAYLOAD_STORE).delete(id);
    await transactionDone(transaction);
  } finally {
    db.close();
  }
}

export async function clearHistory(): Promise<void> {
  const db = await openDatabase();
  try {
    const transaction = db.transaction(
      [META_STORE, PAYLOAD_STORE],
      "readwrite"
    );
    transaction.objectStore(META_STORE).clear();
    transaction.objectStore(PAYLOAD_STORE).clear();
    await transactionDone(transaction);
  } finally {
    db.close();
  }
}
