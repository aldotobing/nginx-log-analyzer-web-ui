import type { ParsedLogLine } from "./types";

export const LOGIN_PATH_PATTERN =
  /(?:^|\/)(?:wp-login\.php|wp-admin|xmlrpc\.php|login|log-in|signin|sign-in|auth|session|sessions|admin\/login|administrator\/login|user\/login|api\/login)(?:\/|$|\.)/i;

export const BRUTE_FORCE_THRESHOLD = 5;
export const PATH_SCAN_THRESHOLD = 15;

export function isLoginPath(path: string): boolean {
  return LOGIN_PATH_PATTERN.test(path || "");
}

export function classifyAttackBehavior(
  parsedLines: ParsedLogLine[]
): ParsedLogLine[] {
  const failedLoginsByIp = new Map<string, ParsedLogLine[]>();
  const notFoundByIp = new Map<
    string,
    { lines: ParsedLogLine[]; paths: Set<string> }
  >();

  for (const line of parsedLines) {
    if (
      (line.status === "401" || line.status === "403") &&
      LOGIN_PATH_PATTERN.test(line.path || "")
    ) {
      const entries = failedLoginsByIp.get(line.ipAddress) ?? [];
      entries.push(line);
      failedLoginsByIp.set(line.ipAddress, entries);
    }

    if (line.status === "404") {
      const entry = notFoundByIp.get(line.ipAddress) ?? {
        lines: [],
        paths: new Set<string>(),
      };
      entry.lines.push(line);
      entry.paths.add((line.path || "/").toLowerCase());
      notFoundByIp.set(line.ipAddress, entry);
    }
  }

  for (const lines of failedLoginsByIp.values()) {
    if (lines.length < BRUTE_FORCE_THRESHOLD) continue;
    for (const line of lines) {
      if (!line.attackType || line.attackType === "Sensitive Path Probe") {
        line.attackType = "Brute Force";
      }
    }
  }

  for (const entry of notFoundByIp.values()) {
    if (entry.paths.size < PATH_SCAN_THRESHOLD) continue;
    for (const line of entry.lines) {
      if (!line.attackType) line.attackType = "Path Scanning";
    }
  }

  return parsedLines;
}
