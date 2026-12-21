# HTTP Log Analyzer

HTTP Log Analyzer is a browser-based tool for exploring HTTP access logs. Upload a log file, fetch one from a URL, or stream lines live over WebSocket to understand traffic, errors, and suspicious activity.

Parsing and aggregation happen in the browser, so uploaded and fetched logs are never sent to an application server.

**Live app:** https://http-log-analyzer.vercel.app

## Features

- Analyze logs from a dragged/dropped file, a remote URL, or a live WebSocket stream
- Auto-detects common HTTP access-log formats for file and URL analysis
- Traffic overview with request counts, unique IPs, suspicious IPs, and attack signals
- Interactive charts for traffic over time, HTTP methods, status codes, and attack distribution
- Top IPs, requested paths, referrers, and suspicious sources
- Filter reports by status code, HTTP method, IP address, attack type, path, and referrer
- Recent-attacks table with search, type filtering, and pagination
- Live monitoring with buffered updates and automatic reconnect attempts
- Dark and light themes

## Getting Started

### Requirements

- Node.js 18.18 or newer (Node.js 20 LTS recommended)
- pnpm

### Run Locally

```sh
git clone https://github.com/aldotobing/nginx-log-analyzer-web-ui.git
cd nginx-log-analyzer-web-ui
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

1. **File**: Drop an HTTP access log (`.log` or `.txt`) onto the upload panel and wait for browser-side parsing to finish.
2. **URL**: Fetch an access log directly from a remote URL. The server hosting the file must allow cross-origin requests (CORS).
3. **Live stream**: Connect to a WebSocket endpoint that emits one access-log line per message.

Once an analysis is complete, the report provides overview metrics, security signals, request breakdowns, and source details. Use the filters to narrow the report; the **New analysis** button returns to the intake screen.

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
