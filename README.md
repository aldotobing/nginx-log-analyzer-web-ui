# HTTP Log Analyzer

HTTP Log Analyzer is a browser-based tool for exploring HTTP access logs from local files, remote URLs, or live WebSocket streams. Use it to understand traffic, diagnose errors and latency, and spot suspicious activity.

Parsing and aggregation happen in the browser, so uploaded and fetched logs are never sent to an application server.

**Live app:** https://http-log-analyzer.vercel.app

## Features

- Analyze logs from a dragged/dropped file, multiple files at once, a remote URL, or a live WebSocket stream
- Read plain-text logs and browser-decompressed `.gz` files, with source labels for multi-file reports
- Auto-detects Nginx and Apache combined access-log formats for file, URL, and live analysis
- Traffic overview with request counts, unique IPs, suspicious IPs, and attack signals
- Chronological traffic timeline with quick time ranges and custom from/to datetime filters
- Period comparison against the preceding equal-length window, with a two-halves fallback when no time range is set
- Interactive charts for HTTP methods, status classes, exact status codes, attack distribution, and top IPs
- Threat signal cards for brute-force activity, path scanning, possible credential stuffing, elevated 5xx rates, traffic spikes, and automation-heavy traffic
- Client mix insights that classify user agents as browser, Dart/Flutter, bot, CLI tool, or unknown, with top user agents (heuristic)
- Endpoint diagnostics with normalized paths (`/users/123` → `/users/:id`), 4xx/5xx counts, and latency percentiles when request-time fields are present
- Behavior-based detection for brute-force login attempts and 404 path scanning
- Centralized IP inspector drawer with activity profile, attack mix, methods, top paths, and recent requests
- Response-rule generator for Nginx `deny`, Apache `Require`, and Cloudflare WAF blocklists; unchecked clients are treated as trusted and omitted
- Parser diagnostics showing parsed, malformed, unsupported-method, and retained/dropped line counts with rejected-line samples
- Top IPs, requested paths, referrers, and suspicious sources
- Filter reports by status class or exact code, HTTP method, IP address, attack type, normalized path, referrer, and time range
- Shareable view state: active filters and time range are written to the URL, with a copy-link action in the sticky report navigation
- Export the filtered report as JSON or Markdown, export matching request lines as CSV, copy/download block rules, or print/save as PDF
- Recent-attacks table with search, type filtering, and pagination
- Local analysis history for completed file and URL reports (up to 12 entries) with reopen, delete, and clear actions, stored only in browser IndexedDB
- Live monitoring with buffered updates, parse diagnostics, a 50,000-line retention cap, clear-buffer control, and automatic reconnect attempts
- Sticky section navigation with scroll-spy, accessible drawer interactions, responsive layouts, and dark and light themes

## Getting Started

### Requirements

- Node.js 20.9 or newer (Node.js 22 LTS recommended)
- pnpm

### Run Locally

```sh
git clone https://github.com/aldotobing/http-log-analyzer.git
cd http-log-analyzer
pnpm install
pnpm dev
```

Open `http://localhost:3000`.

### Production Build

The app uses Next.js static export, with output written to `out/`:

```sh
pnpm build
npx serve out
```

## Using the App

1. **File**: Drop one or more HTTP access logs (`.log`, `.txt`, or `.gz`) onto the upload panel and wait for browser-side parsing to finish. Multiple files are combined into one report with source labels.
2. **URL**: Fetch a plain or gzip-compressed access log directly from a remote URL. The server hosting the file must allow cross-origin requests (CORS).
3. **Live stream**: Connect to a WebSocket endpoint that emits one access-log line per message. Live mode retains the most recent 50,000 parsed lines and reports dropped lines in data quality diagnostics.

Completed file and URL analyses are saved to local browser history so you can reopen them from **Recent analyses** or the **History** drawer without uploading again. Up to 12 reports are kept in IndexedDB on this device; delete entries individually or clear the archive at any time. Live stream sessions are not recorded.

Once an analysis is complete, the report provides overview metrics, threat signals, period comparison, client insights, request and endpoint diagnostics, parse quality, and source details. Use the filters or time range to narrow the report; exports, period comparison, and print output reflect the active filters. The **Copy link** action in the report navigation copies a URL containing the active filters and time range—re-upload the same log if you open that link in a fresh session. **New analysis** returns to the intake screen and clears report filters from the URL.

Use **Inspect IP** from suspicious lists, threat cards, the recent-attacks table, or response rules to open the IP inspector. In **Response rules**, uncheck any suspicious client you trust to exclude it from generated block rules and review shared or proxied addresses before deploying.

### Supported log formats

- Nginx combined access logs, including optional extra fields such as `$http_x_forwarded_for`, `$request_time`, `$upstream_response_time`, and `$upstream_status`
- Apache combined access logs, with optional extra fields
- ISO-style or `dd/Mon/yyyy:HH:mm:ss` timestamps, with or without timezone offsets

Behavior detection assigns **Brute Force** when an IP has at least 5 failed login-path requests (401/403) and **Path Scanning** when an IP requests at least 15 distinct 404 paths. Path-based probes such as `/wp-login.php` or `/.env` are labeled **Sensitive Path Probe** unless a stronger signature or behavior applies. Client type insights are heuristic and derived from the user-agent string.

## Live Monitoring with WebSocket

The included streamer tails an access-log file and emits each new line to connected clients. The browser parses those lines locally.

### Run the Included Streamer

The streamer uses the `tail` command, so run it on Linux, macOS, WSL, or inside the provided Docker image. From the `websocket-server` directory:

```sh
cd websocket-server
npm install

# Plain WS
WS_PORT=1234 \
LOG_FILE_PATH=/var/log/access.log \
TAIL_LINES=100 \
node server.js

# WSS (provide both certificate paths)
WS_PORT=1234 \
LOG_FILE_PATH=/var/log/access.log \
TAIL_LINES=100 \
SSL_CERT_PATH=/path/to/fullchain.pem \
SSL_KEY_PATH=/path/to/privkey.pem \
node server.js
```

The `KEY=value` example syntax is for POSIX shells. On Windows, use WSL/Git Bash or run the streamer with Docker.

### Run with Docker

```sh
cd websocket-server
docker build -t http-log-streamer .

docker run -d \
  --name http-log-streamer \
  -e WS_PORT=1234 \
  -e LOG_FILE_PATH=/var/log/access.log \
  -e TAIL_LINES=100 \
  -v /var/log:/var/log:ro \
  -p 1234:1234 \
  http-log-streamer
```

For WSS, add `SSL_CERT_PATH` and `SSL_KEY_PATH` environment variables and mount the certificate directory read-only, for example `-v /etc/letsencrypt:/etc/letsencrypt:ro`.

### Run with Docker Compose

From `websocket-server`:

```sh
WS_PORT=1234 \
LOG_FILE_PATH=/var/log/access.log \
TAIL_LINES=100 \
LOG_DIR=/var/log \
docker compose up -d --build
```

Optional variables for WSS:

```sh
SSL_CERT_PATH=/etc/letsencrypt/live/your-domain.com/fullchain.pem
SSL_KEY_PATH=/etc/letsencrypt/live/your-domain.com/privkey.pem
SSL_CERT_DIR=/etc/letsencrypt
```

`LOG_DIR` is the host directory mounted read-only at `/var/log` in the container, and `SSL_CERT_DIR` is mounted at `/etc/letsencrypt`. Keep `LOG_FILE_PATH` and the certificate paths consistent with those mount points.

### Streamer Configuration

| Variable | Required | Description |
| --- | --- | --- |
| `WS_PORT` | Yes | Port the WebSocket server listens on |
| `LOG_FILE_PATH` | Yes | Access-log file to follow with `tail -f` |
| `TAIL_LINES` | Yes | Number of existing lines sent when a client connects |
| `SSL_CERT_PATH` | No | Path to the TLS certificate (requires `SSL_KEY_PATH`) |
| `SSL_KEY_PATH` | No | Path to the TLS private key (requires `SSL_CERT_PATH`) |

### Connect from the UI

- Plain WS: `ws://localhost:1234` or `ws://your-server:1234`
- Secure WSS: `wss://your-domain.com:1234`

If the analyzer page is served over HTTPS, browsers require a `wss://` endpoint to avoid mixed-content blocking.

## Deployment

The live app is deployed on Vercel at https://http-log-analyzer.vercel.app. The project is a static export, so it can also be hosted on any static host:

- Build command: `pnpm build`
- Output directory: `out`

## Privacy and Security

- File contents, fetched logs, and WebSocket lines are parsed in the browser
- Use WSS in production, especially when the analyzer is served over HTTPS
- Make sure the streamer process can read the target log file and run with minimal privileges
- Keep dependencies up to date

## Contributing

Contributions are welcome. Fork the repository, create a branch, and submit a pull request with a clear description of the change.

## License

This project is licensed under the MIT License. See [LICENSE](LICENSE) for details.
