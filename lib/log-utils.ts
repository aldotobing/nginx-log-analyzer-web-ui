import type { ClientType } from "./types";

const MONTHS: Record<string, number> = {
  jan: 0,
  feb: 1,
  mar: 2,
  apr: 3,
  may: 4,
  jun: 5,
  jul: 6,
  aug: 7,
  sep: 8,
  oct: 9,
  nov: 10,
  dec: 11,
};

function applyOffset(
  utcMs: number,
  sign: string | undefined,
  hours: string | undefined,
  minutes: string | undefined
): number {
  if (!sign || hours === undefined || minutes === undefined) return utcMs;
  const offsetMinutes = Number(hours) * 60 + Number(minutes);
  if (!Number.isFinite(offsetMinutes)) return utcMs;
  return utcMs - (sign === "+" ? 1 : -1) * offsetMinutes * 60_000;
}

export function parseTimestampMs(timestamp: string): number | null {
  if (!timestamp) return null;

  const common = timestamp.match(
    /^(\d{1,2})\/([A-Za-z]{3})\/(\d{4}):(\d{2}):(\d{2}):(\d{2})(?:\s*([+-])(\d{2}):?(\d{2}))?/
  );
  if (common) {
    const month = MONTHS[common[2].toLowerCase()];
    if (month === undefined) return null;

    const day = Number(common[1]);
    const year = Number(common[3]);
    const hour = Number(common[4]);
    const minute = Number(common[5]);
    const second = Number(common[6]);
    if (
      day < 1 ||
      day > 31 ||
      hour > 23 ||
      minute > 59 ||
      second > 60
    ) {
      return null;
    }

    const utc = Date.UTC(year, month, day, hour, minute, Math.min(second, 59));
    return applyOffset(utc, common[7], common[8], common[9]);
  }

  const iso = timestamp.match(
    /^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2}):(\d{2})(?:\.(\d{1,3}))?(Z|[+-]\d{2}:?\d{2})?/
  );
  if (iso) {
    const year = Number(iso[1]);
    const month = Number(iso[2]) - 1;
    const day = Number(iso[3]);
    const hour = Number(iso[4]);
    const minute = Number(iso[5]);
    const second = Number(iso[6]);
    const fraction = iso[7] ? Number(iso[7].padEnd(3, "0")) : 0;
    if (
      month < 0 ||
      month > 11 ||
      day < 1 ||
      day > 31 ||
      hour > 23 ||
      minute > 59 ||
      second > 60
    ) {
      return null;
    }

    let utc = Date.UTC(year, month, day, hour, minute, Math.min(second, 59), fraction);
    const zone = iso[8];
    if (zone && zone !== "Z") {
      const sign = zone[0];
      const digits = zone.slice(1).replace(":", "");
      utc = applyOffset(utc, sign, digits.slice(0, 2), digits.slice(2, 4));
    }
    return utc;
  }

  const parsed = Date.parse(timestamp);
  return Number.isNaN(parsed) ? null : parsed;
}

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const HEX_ID_PATTERN = /^[0-9a-f]{8,}$/i;
const NUMERIC_ID_PATTERN = /^\d+$/;

const BOT_UA_PATTERN =
  /(?:bot|crawler|spider|slurp|bingpreview|facebookexternalhit|twitterbot|linkedinbot|discordbot|slackbot|whatsapp|telegrambot|google-inspectiontool|petalbot|yandex|baiduspider|duckduckbot|applebot|semrush|ahrefs|mj12bot|dotbot|bytespider|gptbot|claudebot|ccbot|anthropic|embeddings)/i;

const TOOL_UA_PATTERN =
  /(?:curl|wget|python-requests|python-urllib|httpx|aiohttp|go-http-client|java\/|okhttp|apache-httpclient|axios|node-fetch|undici|libwww|scrapy|httpie|postmanruntime|insomnia|powershell|winhttp|headlesschrome|phantomjs|selenium|playwright|puppeteer|sqlmap|nikto|nmap|masscan|zgrab|nuclei|dirbuster|gobuster|ffuf|wpscan|hydra|deno\/|bun\/|ruby|php\/|guzzlehttp|restsharp|reqwest|libcurl|faraday|httparty|typhoeus)/i;

const DART_UA_PATTERN = /(?:dart\/|dart:io|flutter)/i;

const BROWSER_UA_PATTERN =
  /(?:mozilla\/|applewebkit|gecko\/|chrome\/|safari\/|firefox\/|edg\/|opr\/)/i;

export function classifyUserAgent(userAgent: string): ClientType {
  const value = (userAgent || "").trim();
  if (!value || value === "-") return "unknown";
  if (BOT_UA_PATTERN.test(value)) return "bot";
  if (DART_UA_PATTERN.test(value)) return "dart";
  if (TOOL_UA_PATTERN.test(value)) return "tool";
  if (BROWSER_UA_PATTERN.test(value)) return "browser";
  return "unknown";
}

export function normalizePath(path: string): string {
  let value = (path || "/").split("?")[0].split("#")[0].trim();

  if (/^https?:\/\//i.test(value)) {
    try {
      value = new URL(value).pathname;
    } catch {
      return "/";
    }
  }

  if (!value.startsWith("/")) value = `/${value}`;
  value = value.replace(/\/{2,}/g, "/");
  if (value.length > 1) value = value.replace(/\/+$/, "");
  if (!value || value === "/") return "/";

  const normalized = value
    .split("/")
    .map((segment) => {
      if (!segment) return "";
      if (NUMERIC_ID_PATTERN.test(segment)) return ":id";
      if (UUID_PATTERN.test(segment)) return ":id";
      if (HEX_ID_PATTERN.test(segment)) return ":id";
      return segment;
    })
    .join("/");

  return normalized || "/";
}
