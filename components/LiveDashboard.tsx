"use client";

import { useState, useEffect, useRef, useCallback } from 'react';
import { aggregateLogData } from '../lib/log-aggregator';
import { Dashboard } from './Dashboard';
// import { LiveLogViewer } from './LiveLogViewer';
import { Eye, EyeOff, XCircle } from 'lucide-react';

// Create a worker for single line parsing
const createSingleLineParserWorker = () => {
  return new Worker(new URL('../workers/singleLineParser.js', import.meta.url));
};

export interface LogData {
  requestStats: {
    uniqueIPs: number;
    totalRequests: number;
    totalAttackAttempts: number;
    parseErrors: number;
  };
  httpMethods: { [method: string]: number };
  statusCodes: { "2xx": number; "3xx": number; "4xx": number; "5xx": number; [key: string]: number };
  attackDistribution: { [attack: string]: number };
  trafficOverTime: { hour: number; count: number }[];
  topIp: { [ip: string]: number };
  topReferrers: { [referrer: string]: number };
  topRequestedUrls: { [url: string]: number };
  suspiciousIps: { 
    [ip: string]: {
      attackCount: number;
      requestCount: number;
      lastSeen: string;
      uniquePaths: number;
      uniqueUserAgents: number;
      bandwidthUsage: number;
      methods: { [method: string]: number };
      statusCodes: { "2xx": number; "3xx": number; "4xx": number; "5xx": number; [key: string]: number };
    } 
  };
  recentAttacks: any[];
}

const MAX_RECONNECT_ATTEMPTS = 5;
const BASE_RECONNECT_DELAY = 2000; // 2 seconds
const MAX_RECONNECT_DELAY = 30000; // 30 seconds
const PING_INTERVAL = 30000; // 30 seconds
const PONG_TIMEOUT = 10000; // 10 seconds

export function LiveDashboard({ wsUrl: initialWsUrl }: { wsUrl: string }) {
  const [logData, setLogData] = useState<LogData | null>(null);
  const [parsedLines, setParsedLines] = useState<any[]>([]);
  const [isConnected, setIsConnected] = useState(false);
  const [error, setError] = useState<React.ReactNode | null>(null);
  const [reconnectAttempts, setReconnectAttempts] = useState(0);
  const [currentTime, setCurrentTime] = useState(new Date());
  const [showWsUrl, setShowWsUrl] = useState(false);
  const [connectionStatus, setConnectionStatus] = useState<'connecting' | 'connected' | 'disconnected' | 'reconnecting'>('connecting');
  const [wsUrl, setWsUrl] = useState(initialWsUrl);
  const [newWsUrl, setNewWsUrl] = useState(initialWsUrl);
  const [recentLogLines, setRecentLogLines] = useState<string[]>([]); // New state for recent log lines
  const wsRef = useRef<WebSocket | null>(null);
  const reconnectTimeoutRef = useRef<NodeJS.Timeout | undefined>();
  const pingIntervalRef = useRef<NodeJS.Timeout | null>(null);
  const pongTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const lastMessageTime = useRef<number>(Date.now());
  const reconnectDelay = useRef(BASE_RECONNECT_DELAY);
  const logParserWorkerRef = useRef<Worker | null>(null);

  // Update wsUrl and newWsUrl when initialWsUrl changes
  useEffect(() => {
    setWsUrl(initialWsUrl);
    setNewWsUrl(initialWsUrl);
  }, [initialWsUrl]);

  const calculateReconnectDelay = (attempt: number) => {
    return Math.min(BASE_RECONNECT_DELAY * Math.pow(2, attempt), MAX_RECONNECT_DELAY);
  };

  

  const handleNewLogLine = useCallback((line: string) => {
    // console.log('Received log line:', line);
    
    // Add to recent log lines for the viewer
    setRecentLogLines(prev => {
      const updated = [line, ...prev];
      return updated.slice(0, 100); // Keep only the last 100 lines
    });
    
    // Create a new worker for each line to avoid queueing issues
    const worker = createSingleLineParserWorker();
    
    worker.onmessage = (event) => {
      if (event.data.error) {
        console.error('Error parsing log line:', event.data.error);
      } else if (event.data.parsedLine) {
        const parsedLine = event.data.parsedLine;
        // console.log('Parsed line:', parsedLine);
        
        if (parsedLine.attackType) {
          // console.log('ATTACK DETECTED:', parsedLine.attackType, 'in line:', line);
        }
        
        setParsedLines(prevLines => {
          const updatedLines = [parsedLine, ...prevLines];
          setLogData(aggregateLogData(updatedLines));
          return updatedLines;
        });
      }
      worker.terminate();
    };
    
    worker.onerror = (error) => {
      console.error('Worker error:', error);
      worker.terminate();
    };
    
    // Send the log line to the worker for parsing
    worker.postMessage({
      line: line,
      format: 'nginx' // or make this configurable
    });
  }, []);

  const setupPingPong = useCallback(() => {
    if (pingIntervalRef.current) {
      clearInterval(pingIntervalRef.current);
    }
    if (pongTimeoutRef.current) {
      clearTimeout(pongTimeoutRef.current);
    }

    pingIntervalRef.current = setInterval(() => {
      if (wsRef.current?.readyState === WebSocket.OPEN) {
        try {
          wsRef.current.send(JSON.stringify({ type: 'ping' }));
          
          pongTimeoutRef.current = setTimeout(() => {
            if (wsRef.current) {
              console.warn('No pong received, closing connection');
              wsRef.current.close(4000, 'Pong timeout');
            }
          }, PONG_TIMEOUT);
        } catch (error) {
          console.error('Error sending ping:', error);
        }
      }
    }, PING_INTERVAL);
  }, []);

  const connectWebSocket = useCallback((url: string = wsUrl) => {
    if (reconnectTimeoutRef.current) {
      clearTimeout(reconnectTimeoutRef.current);
      reconnectTimeoutRef.current = undefined;
    }

    if (!url) {
      setError(
        <div>
          <p className="font-medium">WebSocket URL is not configured.</p>
          <p className="mt-2 font-medium">Please:</p>
          <ul className="list-disc list-inside mt-1 space-y-1">
            <li>Enter a valid WebSocket URL in the input field</li>
            <li>Ensure the URL starts with ws:// or wss://</li>
            <li>Verify the server is accessible</li>
          </ul>
          <p className="mt-2 font-medium">Example URLs:</p>
          <ul className="list-disc list-inside mt-1 space-y-1">
            <li>ws://localhost:8080</li>
            <li>wss://your-server.com/websocket</li>
          </ul>
        </div>
      );
      return;
    }

    try {
      if (wsRef.current) {
        wsRef.current.close();
      }
      
      setConnectionStatus('connecting');
      const ws = new WebSocket(url);
      wsRef.current = ws;

      ws.onopen = () => {
        // console.log('WebSocket connected to:', url);
        // Check if component is still mounted before updating state
        if (!wsRef.current) return;
        setIsConnected(true);
        setConnectionStatus('connected');
        setError(null);
        setReconnectAttempts(0);
        reconnectDelay.current = BASE_RECONNECT_DELAY;
        lastMessageTime.current = Date.now();
        setupPingPong();
        // Update the wsUrl state to reflect the currently connected URL
        setWsUrl(url);
      };

      ws.onmessage = (event) => {
        // Check if component is still mounted before handling messages
        if (!wsRef.current) return;
        
        if (typeof event.data === 'string') {
          lastMessageTime.current = Date.now();
          // console.log('WebSocket message received:', event.data);
          
          try {
            const data = JSON.parse(event.data);
            if (data.type === 'pong') {
              if (pongTimeoutRef.current) {
                clearTimeout(pongTimeoutRef.current);
                pongTimeoutRef.current = null;
              }
              // console.log('Pong received');
              return;
            }
          } catch (e) {
            // Not a JSON message, treat as log line
            // console.log('Treating message as log line');
            handleNewLogLine(event.data);
          }
        }
      };

      ws.onclose = (event) => {
        // console.log('WebSocket closed:', event.code, event.reason);
        // Don't update state if component is unmounting
        if (!wsRef.current) return;
        
        setIsConnected(false);
        
        // Clear any existing ping/pong timeouts
        if (pingIntervalRef.current) {
          clearInterval(pingIntervalRef.current);
          pingIntervalRef.current = null;
        }
        
        if (pongTimeoutRef.current) {
          clearTimeout(pongTimeoutRef.current);
          pongTimeoutRef.current = null;
        }
        
        // Special handling for our forced reconnection
        if (event.code === 4001) { // Our custom code for visibility change
            // console.log('Reconnecting after visibility change...');
          connectWebSocket();
          return;
        }
        
        // Only attempt to reconnect if the closure was unexpected
        if (event.code !== 1000 && event.code !== 1005) {
          const nextAttempt = reconnectAttempts + 1;
          if (nextAttempt < MAX_RECONNECT_ATTEMPTS) {
            setConnectionStatus('reconnecting');
            setReconnectAttempts(nextAttempt);
            reconnectDelay.current = calculateReconnectDelay(nextAttempt);
            
            reconnectTimeoutRef.current = setTimeout(() => {
              // console.log(`Attempting to reconnect (${nextAttempt + 1}/${MAX_RECONNECT_ATTEMPTS})...`);
              connectWebSocket();
            }, reconnectDelay.current);
            
            setError(
              <div>
                <p>Connection lost. Reconnecting in {reconnectDelay.current / 1000} seconds... (Attempt {nextAttempt + 1}/{MAX_RECONNECT_ATTEMPTS})</p>
              </div>
            );
          } else {
          setConnectionStatus('disconnected');
          setError(
            <div>
              <p className="font-medium">Connection lost. Reached maximum reconnection attempts ({MAX_RECONNECT_ATTEMPTS}).</p>
              <p className="mt-2 font-medium">Please check:</p>
              <ul className="list-disc list-inside mt-1 space-y-1">
                <li>Your network connection</li>
                <li>The WebSocket server URL is correct</li>
                <li>The server is running and accessible</li>
                <li>Firewall or proxy settings are not blocking the connection</li>
              </ul>
              <p className="mt-2 font-medium">You can try:</p>
              <ul className="list-disc list-inside mt-1 space-y-1">
                <li>Verifying the URL and connecting again</li>
                <li>Checking your network connection</li>
                <li>Contacting your system administrator if the issue persists</li>
              </ul>
            </div>
          );
        }
        } else {
          setConnectionStatus('disconnected');
          setError(
            <div>
              <p className="font-medium">Connection closed by the server.</p>
              <p className="mt-2 font-medium">Possible reasons:</p>
              <ul className="list-disc list-inside mt-1 space-y-1">
                <li>Server intentionally closed the connection</li>
                <li>Network interruption</li>
                <li>Server maintenance or restart</li>
              </ul>
              <p className="mt-2 font-medium">Please check:</p>
              <ul className="list-disc list-inside mt-1 space-y-1">
                <li>Your network connection</li>
                <li>The WebSocket server status</li>
                <li>Firewall or proxy settings</li>
              </ul>
              <p className="mt-2">You can try reconnecting or verifying the server status.</p>
            </div>
          );
        }
      };

      ws.onerror = (error) => {
        // Check if component is still mounted before handling errors
        if (!wsRef.current) return;
        
        console.error('WebSocket error:', error);
        setError(
          <div>
            <p className="font-medium">Connection error occurred.</p>
            <p className="mt-2 font-medium">Please check:</p>
            <ul className="list-disc list-inside mt-1 space-y-1">
              <li>The WebSocket server URL is correct</li>
              <li>The server is running and accessible</li>
              <li>Your network connection is stable</li>
            </ul>
            <p className="mt-2 font-medium">You can try:</p>
            <ul className="list-disc list-inside mt-1 space-y-1">
              <li>Verifying the URL and connecting again</li>
              <li>Checking your network connection</li>
              <li>Contacting your system administrator if the issue persists</li>
            </ul>
          </div>
        );
      };
    } catch (error) {
      console.error('Failed to create WebSocket:', error);
      setError('Failed to create WebSocket connection');
    }
  }, [wsUrl, reconnectAttempts, handleNewLogLine, setupPingPong]);

  // Update clock every second
  useEffect(() => {
    const timer = setInterval(() => {
      setCurrentTime(new Date());
    }, 1000);

    return () => {
      clearInterval(timer);
    };
  }, []);

  // Handle visibility changes and wake from sleep
  const visibilityChangeTimeout = useRef<NodeJS.Timeout | null>(null);

  useEffect(() => {
    const handleVisibilityChange = () => {
      if (visibilityChangeTimeout.current) {
        clearTimeout(visibilityChangeTimeout.current);
      }

      visibilityChangeTimeout.current = setTimeout(() => {
        if (document.visibilityState === 'visible') {
          console.log('Tab became visible, checking connection...');
          
          // Check if connection is still alive before forcing reconnection
          if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
            // Connection is still open, check if we've received messages recently
            const timeSinceLastMessage = Date.now() - lastMessageTime.current;
            // If we haven't received a message in over 60 seconds, force reconnection
            if (timeSinceLastMessage > 60000) {
              console.log('Forcing WebSocket reconnection due to inactivity...');
              // Close with a custom code that indicates we want to reconnect
              wsRef.current.close(4001, 'Tab became visible after inactivity');
            }
          } else if (wsRef.current) {
            console.log('Forcing WebSocket reconnection...');
            // Close with a custom code that indicates we want to reconnect
            wsRef.current.close(4001, 'Tab became visible');
          } else {
            connectWebSocket();
          }
        }
      }, 1000); // 1 second debounce
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => {
      if (visibilityChangeTimeout.current) {
        clearTimeout(visibilityChangeTimeout.current);
      }
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [connectWebSocket]);

  // Initial connection
  useEffect(() => {
    // Only reset log data when connecting to a new URL (not on reconnections)
    if (wsUrl !== wsRef.current?.url) {
      setLogData(null);
      setParsedLines([]);
    }
    connectWebSocket(wsUrl);
    
    return () => {
      if (wsRef.current) {
        // Clear event handlers to prevent state updates after unmount
        wsRef.current.onopen = null;
        wsRef.current.onmessage = null;
        wsRef.current.onerror = null;
        wsRef.current.onclose = null;
        wsRef.current.close();
      }
      if (reconnectTimeoutRef.current) {
        clearTimeout(reconnectTimeoutRef.current);
      }
      if (pingIntervalRef.current) {
        clearInterval(pingIntervalRef.current);
      }
      if (pongTimeoutRef.current) {
        clearTimeout(pongTimeoutRef.current);
      }
    };
  }, [connectWebSocket, wsUrl]);

  return (
    <div className="space-y-5">
      {/* Connection Status Header */}
      <div className="ops-panel p-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          {/* Connection Status Card */}
          <div className="flex items-center space-x-3">
            <div className={`w-3 h-3 rounded-full ${
              connectionStatus === 'connected' ? 'bg-[#247a7a] dark:bg-[#65c5bd] animate-pulse' : 
              connectionStatus === 'connecting' ? 'bg-[#b8742a]' : 
              connectionStatus === 'reconnecting' ? 'bg-[#b8742a] animate-pulse' : 
              'bg-[#bb4545]'
            }`}></div>
            <div className="min-w-0">
              <div className="text-base font-semibold text-[#1d252c] dark:text-[#f3f7f5] truncate">
                {connectionStatus === 'connected' ? 'Live Connection' : 
                 connectionStatus === 'connecting' ? 'Connecting...' : 
                 connectionStatus === 'reconnecting' ? 'Reconnecting...' : 
                 'Disconnected'}
              </div>
              {wsUrl && (
                <div className="flex items-center space-x-2 mt-1">
                  {showWsUrl ? (
                    <div className="text-sm text-[#68757d] dark:text-[#9eaaaf] font-mono truncate" title={wsUrl}>
                      {wsUrl}
                    </div>
                  ) : (
                    <div className="text-sm text-[#68757d] dark:text-[#9eaaaf] font-mono truncate">
                      endpoint hidden
                    </div>
                  )}
                  <button 
                    onClick={() => setShowWsUrl(!showWsUrl)}
                    className="text-[#77848b] hover:text-[#1d252c] dark:text-[#87949b] dark:hover:text-[#f3f7f5] focus:outline-none"
                    aria-label={showWsUrl ? "Hide URL" : "Show URL"}
                  >
                    {showWsUrl ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                  </button>
                </div>
              )}
              {connectionStatus === 'reconnecting' && (
                <div className="text-sm text-[#b8742a] dark:text-[#d29243] mt-1">
                  Attempt {reconnectAttempts + 1}/{MAX_RECONNECT_ATTEMPTS}
                </div>
              )}
            </div>
          </div>
          
          {/* Connection Controls */}
          <div className="flex items-center space-x-2">
            {connectionStatus === 'connected' || connectionStatus === 'connecting' || connectionStatus === 'reconnecting' ? (
              <button
                onClick={() => {
                  if (wsRef.current) {
                    wsRef.current.close(1000, 'User disconnected');
                  }
                }}
                className="h-9 rounded-lg bg-[#bb4545] px-3 text-sm font-semibold text-white transition-colors hover:bg-[#9f3535]"
              >
                Disconnect
              </button>
            ) : (
              <button
                onClick={() => {
                  setWsUrl(newWsUrl);
                  connectWebSocket(newWsUrl);
                }}
                className="h-9 rounded-lg bg-[#1f595c] px-3 text-sm font-semibold text-white transition-colors hover:bg-[#17484b] dark:bg-[#2f9993] dark:text-[#071012] dark:hover:bg-[#65c5bd]"
              >
                Connect
              </button>
            )}
            
            {/* Clock Card */}
            <div className="min-w-[180px] rounded-lg border border-[#d8e0de] bg-[#f8faf9] px-3 py-2 dark:border-[#2b363c] dark:bg-[#11191d]">
              <div className="text-center">
                <div className="text-xs text-[#68757d] dark:text-[#9eaaaf] font-medium">
                  {currentTime.toLocaleDateString(undefined, {
                    weekday: 'short',
                    month: 'short',
                    day: 'numeric'
                  })}
                </div>
                <div className="text-lg font-bold text-[#1d252c] dark:text-[#f3f7f5]">
                  {currentTime.toLocaleTimeString([], {
                    hour: '2-digit',
                    minute: '2-digit',
                    second: '2-digit'
                  })}
                </div>
              </div>
            </div>
          </div>
        </div>
        
        {/* URL Input when disconnected */}
        {connectionStatus !== 'connected' && connectionStatus !== 'connecting' && connectionStatus !== 'reconnecting' && (
          <div className="mt-3 flex flex-col sm:flex-row sm:items-center gap-2">
            <input
              type="text"
              value={newWsUrl}
              onChange={(e) => setNewWsUrl(e.target.value)}
              placeholder="Enter WebSocket URL"
              className="flex-1 rounded-lg border border-[#cfd8d6] bg-white px-3 py-2 text-sm text-[#1d252c] outline-none focus:border-[#247a7a] focus:ring-2 focus:ring-[#247a7a]/20 dark:border-[#303a40] dark:bg-[#12191d] dark:text-[#f3f7f5]"
            />
          </div>
        )}
      </div>

      {error && (
        <div className="rounded-lg border border-[#f0c7c7] bg-[#fff6f6] p-4 dark:border-[#5a2b2f] dark:bg-[#211316]">
          <div className="flex">
            <div className="flex-shrink-0">
              <XCircle className="h-5 w-5 text-[#bb4545] dark:text-[#df6969]" />
            </div>
            <div className="ml-3">
              <div className="text-sm text-[#9b4548] whitespace-pre-line dark:text-[#e69a9a]">{error}</div>
            </div>
          </div>
        </div>
      )}
      
      {logData && parsedLines.length > 0 ? (
        <Dashboard stats={logData} parsedLines={parsedLines} />
      ) : (
        <div className="ops-panel flex h-64 items-center justify-center">
          <div className="text-center">
            <p className="text-[#68757d] dark:text-[#9eaaaf]">Waiting for log data...</p>
          </div>
        </div>
      )}
      
      {/* Live Log Viewer - Always show, even when no data */}
      {/* <div className="mt-6">
        <LiveLogViewer logLines={recentLogLines} />
      </div> */}
    </div>
  );
}

export default LiveDashboard;
