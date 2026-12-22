const validHttpMethods = [
  "GET",
  "POST",
  "PUT",
  "DELETE",
  "HEAD",
  "OPTIONS",
  "PATCH",
  "CONNECT",
  "TRACE",
];

const attackPatterns = {
  "SQL Injection": new RegExp(
    [
      "(?:%27|'|%2527)\\s*(?:--|#|/\\*|\\b(?:OR|AND|X?OR|UNION|SELECT|INSERT|UPDATE|DELETE|DROP|WAITFOR)\\b)",
      "(?:;|%3[bB])\\s*(?:SELECT|INSERT|UPDATE|DELETE|DROP|ALTER|CREATE|EXEC|UNION|WAITFOR|SLEEP|SHUTDOWN)\\b",
      "\\b(?:UNION\\s+(?:ALL\\s+)?SELECT|SELECT\\s+.*?\\bFROM|INSERT\\s+INTO|DELETE\\s+FROM|UPDATE\\s+\\w+\\s+SET|DROP\\s+(?:TABLE|DATABASE)|CREATE\\s+(?:TABLE|DATABASE)|ALTER\\s+TABLE)\\b",
      "(?:\\b(?:OR|AND|X?OR|NOT)\\b|\\|\\||&&)\\s*(?:['\"(]|\\d+\\s*(?:=|<>|!=|<|>|LIKE)\\s*\\d+)",
      "[?&][^=]+=[^&]*(?:'|%27)[^&]*(?:=|--|%23|/\\*|\\b(?:OR|AND|UNION|SELECT)\\b)",
      "\\b(?:EXEC(?:UTE)?(?:\\(|\\s)|EXEC\\s+SP_|XP_|sp_|xp_|WAITFOR\\s+DELAY|SLEEP\\s*\\(|BENCHMARK\\s*\\(|PG_SLEEP\\s*\\(|UPDATEXML\\s*\\(|EXTRACTVALUE\\s*\\()",
      "\\b(?:CHAR\\(|CONCAT\\(|GROUP_CONCAT\\()",
      "(?:--\\s|%23|/\\*.*?\\*/)",
    ].join("|"),
    "i"
  ),

  XSS: new RegExp(
    [
      "<script[^>]*>",
      "javascript:",
      "(?:on(?:load|error|click|mouse(?:over|out|move)|key(?:down|up|press)|submit|focus|blur|change))\\s*=",
      "eval\\s*\\(",
      "document\\.(?:cookie|location|write|URL|referrer)",
      "<(?:iframe|img|svg|object|embed|frame|frameset|meta|link|form|input|button|textarea|select|option|style|base|body|html)",
      "expression\\s*\\(",
      "data:text(?:html|javascript)",
      "vbscript:",
    ].join("|"),
    "i"
  ),

  "Command Injection": new RegExp(
    [
      "(?:[;&|`$(\\s]|%3[bBcC]|%26%26|%7[cC])\\s*(?:cat|ls|uname|whoami|pwd|rm|touch|wget|curl|scp|rsync|ftp|nc|ncat|nmap|ping|traceroute|telnet|ssh|bash|sh|zsh|dash|powershell|cmd\\.exe|cmd\\/c)\\b",
      "\\$\\s*\\(.*\\)",
      "`.*`",
      "\\|\\|\\s*\\w+",
      "&&\\s*\\w+",
      "\\|\\s*\\w+",
      ">\\s*\\w+",
      "<\\s*\\w+",
      "\\b(?:exec|system|passthru|shell_exec|popen|proc_open|pcntl_exec)\\s*\\(",
    ].join("|"),
    "i"
  ),

  "Directory Traversal": new RegExp(
    [
      "(?:^|/|\\\\)(?:\\.{1,2}[\\./\\\\]){2,}",
      "(?:^|/|\\\\)(?:%2e%2e|%252e%252e|%c0%ae%c0%ae|%u002e%u002e)[/\\\\]",
      "/(?:etc/(?:passwd|shadow|group|hosts)|proc/self/environ|windows/win\\.ini|boot\\.ini|php\\.ini|my\\.cnf)(?:/|$|\\x00)",
      "^[a-zA-Z]:\\\\[^/]+",
      "\\.\\.\\.(?:%2f|%252f|%5c|%255c)",
      "\\\\x00|%00|\\\\0",
      "%25(?:2e|25|5c|2f|5f|3d|3f|26|3a|3b)",
    ].join("|"),
    "i"
  ),

  "Sensitive Path Probe": new RegExp(
    [
      "\\b(?:wp-|wp_|xmlrpc\\.php|wp-login\\.php|wp-admin/)\\b",
      "\\b(?:/admin/|/wp-admin/|/administrator/|/backend/|/control/|/cp/|/cpanel/|/manager/|/admincp/|/admin[1-9]|/admin10/)\\b",
      "\\b(?:/login\\.(?:php|asp|aspx|jsp|do|pl|cgi|cfm|phtml|shtml|rb|py))\\b",
      "(?:/wp-login\\.php|/administrator/login|/admin/login|/user/login|/auth/login|/api/login|/v\\d+/login)",
      "(?:^|/)(?:\\.env(?:\\..*)?|\\.git(?:/|$)|\\.svn(?:/|$)|phpmyadmin|pma(?:/|$)|server-status|server-info|actuator(?:/|$)|console(?:/|$)|web-console(?:/|$)|manager/html|jmx-console|xmlrpc\\.php)(?:/|\\?|$)",
    ].join("|"),
    "i"
  ),
};

function decodeForInspection(value) {
  let decoded = value;
  for (let pass = 0; pass < 2; pass++) {
    try {
      const next = decodeURIComponent(decoded.replace(/\+/g, " "));
      if (next === decoded) break;
      decoded = next;
    } catch {
      break;
    }
  }
  return decoded;
}

function detectAttack(fullPath) {
  const candidate = decodeForInspection(fullPath || "/");
  for (const [type, pattern] of Object.entries(attackPatterns)) {
    if (pattern.test(candidate)) return type;
  }
  return null;
}

function isNumericToken(value) {
  return /^\d+(?:\.\d+)?$/.test(value);
}

function parseExtraFields(suffix) {
  const result = {
    xForwardedFor: "-",
    requestTimeMs: null,
    upstreamResponseTimeMs: null,
    upstreamStatus: null,
  };
  if (!suffix || !suffix.trim()) return result;

  const tokens = [];
  const tokenPattern = /"([^"]*)"|(\S+)/g;
  let match;
  while ((match = tokenPattern.exec(suffix)) !== null) {
    tokens.push({
      value: match[1] !== undefined ? match[1] : match[2],
      quoted: match[1] !== undefined,
    });
  }
  if (tokens.length === 0) return result;

  let index = 0;
  if (tokens[0].quoted && !isNumericToken(tokens[0].value)) {
    result.xForwardedFor = tokens[0].value || "-";
    index = 1;
  }

  for (; index < tokens.length; index++) {
    const token = tokens[index].value.trim();
    if (!token || token === "-") continue;

    if (
      result.requestTimeMs !== null &&
      result.upstreamStatus === null &&
      /^[1-5]\d{2}$/.test(token)
    ) {
      result.upstreamStatus = token;
      continue;
    }

    if (!isNumericToken(token)) continue;
    const seconds = Number(token);
    if (!Number.isFinite(seconds) || seconds < 0 || seconds > 3600) continue;
    const ms = Math.round(seconds * 1000);
    if (result.requestTimeMs === null) {
      result.requestTimeMs = ms;
    } else if (result.upstreamResponseTimeMs === null) {
      result.upstreamResponseTimeMs = ms;
    }
  }

  return result;
}

function parseNginxLine(line) {
  const match = line.match(
    /^(?:\d{4}-\d{2}-\d{2}[T ]\S+\s+)?(\S+) - (\S+) \[([^\]]+)\] "(\S+) ([^"]*?)(?:\s+HTTP\/[\d.]+)?" (\d{3}) (\d+|-) "([^"]*)" "([^"]*)"(.*)$/
  );
  if (!match) return null;

  const fullPath = match[5];
  const queryIndex = fullPath.indexOf("?");
  const path = queryIndex === -1 ? fullPath : fullPath.slice(0, queryIndex);
  const query = queryIndex === -1 ? "" : fullPath.slice(queryIndex + 1);
  const extras = parseExtraFields(match[10] || "");

  return {
    ipAddress: match[1],
    remoteUser: match[2],
    timestamp: match[3],
    method: match[4],
    path,
    query,
    fullPath,
    status: match[6],
    bodyBytesSent: match[7] === "-" ? "0" : match[7],
    referer: match[8],
    userAgent: match[9],
    xForwardedFor: extras.xForwardedFor,
    requestTimeMs: extras.requestTimeMs,
    upstreamResponseTimeMs: extras.upstreamResponseTimeMs,
    upstreamStatus: extras.upstreamStatus,
  };
}

function parseApacheLine(line) {
  const match = line.match(
    /^(?:\d{4}-\d{2}-\d{2}[T ]\S+\s+)?(\S+)\s+\S+\s+(\S+)\s+\[([^\]]+)\]\s+"(\S+)\s+([^\s"]+)(?:\s+HTTP\/[\d.]+)?"\s+(\d{3})\s+(\d+|-)(?:\s+"([^"]*)"\s+"([^"]*)")?(.*)$/
  );
  if (!match) return null;

  const fullPath = match[5];
  const queryIndex = fullPath.indexOf("?");
  const path = queryIndex === -1 ? fullPath : fullPath.slice(0, queryIndex);
  const query = queryIndex === -1 ? "" : fullPath.slice(queryIndex + 1);
  const extras = parseExtraFields(match[10] || "");

  return {
    ipAddress: match[1],
    remoteUser: match[2],
    timestamp: match[3],
    method: match[4],
    path,
    query: query || "",
    fullPath,
    status: match[6],
    bodyBytesSent: match[7] === "-" ? "0" : match[7],
    referer: match[8] || "-",
    userAgent: match[9] || "-",
    xForwardedFor: extras.xForwardedFor,
    requestTimeMs: extras.requestTimeMs,
    upstreamResponseTimeMs: extras.upstreamResponseTimeMs,
    upstreamStatus: extras.upstreamStatus,
  };
}

function parseLine(line, format) {
  try {
    if (format === "nginx" || format === "auto") {
      const parsed = parseNginxLine(line);
      if (parsed || format === "nginx") return parsed;
    }
    if (format === "apache" || format === "auto") {
      return parseApacheLine(line);
    }
    return null;
  } catch {
    return null;
  }
}

self.onmessage = (e) => {
  const data = e.data || {};
  const logContent = data.logContent || "";
  const format = data.format || "nginx";
  const lines = logContent.split(/\r?\n/);
  const totalInputLines = lines.length;
  const parsedLines = [];
  const sampleInvalidLines = [];
  let malformedLines = 0;
  let unsupportedMethodLines = 0;
  let ignoredBlankLines = 0;

  const addInvalidSample = (line) => {
    if (sampleInvalidLines.length >= 5) return;
    sampleInvalidLines.push(line.slice(0, 240));
  };

  for (let index = 0; index < lines.length; index++) {
    if (index > 0 && index % 1000 === 0) {
      self.postMessage({
        progress: Math.round((index / totalInputLines) * 100),
      });
    }

    const trimmedLine = lines[index].trim();
    if (!trimmedLine) {
      ignoredBlankLines++;
      continue;
    }

    const parsedLine = parseLine(trimmedLine, format);
    if (!parsedLine) {
      malformedLines++;
      addInvalidSample(trimmedLine);
      continue;
    }

    if (!validHttpMethods.includes(parsedLine.method)) {
      unsupportedMethodLines++;
      addInvalidSample(trimmedLine);
      continue;
    }

    const attackType = detectAttack(parsedLine.fullPath || parsedLine.path);
    parsedLines.push({ ...parsedLine, attackType });
  }

  const diagnostics = {
    totalLines: parsedLines.length + malformedLines + unsupportedMethodLines,
    parsedLines: parsedLines.length,
    malformedLines,
    unsupportedMethodLines,
    ignoredBlankLines,
    sampleInvalidLines,
  };

  if (parsedLines.length === 0) {
    self.postMessage({
      error:
        "This file doesn't appear to be a valid HTTP access log. Please check the format and try again.",
      diagnostics,
    });
    return;
  }

  self.postMessage({ parsedLines, diagnostics });
};
