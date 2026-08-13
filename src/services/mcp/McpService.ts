import {McpServer, McpTool} from '@/types';

/**
 * Minimal MCP client for remote servers (Streamable HTTP / SSE transports).
 *
 * Only the handshake and `tools/list` are implemented: Android cannot spawn
 * stdio subprocesses, and local models here are too small for reliable tool
 * calling, so the tool inventory is used for display + prompt context.
 */

const PROTOCOL_VERSION = '2024-11-05';
const REQUEST_TIMEOUT_MS = 15000;

interface RpcResult {
  result?: any;
  error?: {code: number; message: string};
}

/** Parses either a plain JSON body or an SSE stream carrying one JSON message. */
function parseRpcBody(contentType: string, body: string): RpcResult {
  if (contentType.includes('text/event-stream')) {
    const dataLines = body
      .split(/\r?\n/)
      .filter(l => l.startsWith('data:'))
      .map(l => l.slice(5).trim())
      .filter(Boolean);
    for (const line of dataLines.reverse()) {
      try {
        const msg = JSON.parse(line);
        if (msg.result || msg.error) {
          return msg;
        }
      } catch {
        // keep scanning
      }
    }
    throw new Error('SSE 响应中没有有效的 JSON-RPC 消息');
  }
  return JSON.parse(body);
}

async function rpc(
  server: McpServer,
  method: string,
  params: unknown,
  sessionId: string | null,
  notify = false,
): Promise<{result: any; sessionId: string | null}> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  try {
    const res = await fetch(server.url, {
      method: 'POST',
      signal: controller.signal,
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json, text/event-stream',
        ...(sessionId ? {'Mcp-Session-Id': sessionId} : {}),
        ...(server.headers ?? {}),
      },
      body: JSON.stringify({
        jsonrpc: '2.0',
        ...(notify ? {} : {id: Date.now()}),
        method,
        params,
      }),
    });

    const nextSession = res.headers.get('Mcp-Session-Id') ?? sessionId;
    if (!res.ok) {
      throw new Error(`HTTP ${res.status} ${res.statusText}`);
    }
    if (notify || res.status === 202) {
      return {result: null, sessionId: nextSession};
    }

    const text = await res.text();
    if (!text.trim()) {
      return {result: null, sessionId: nextSession};
    }
    const msg = parseRpcBody(res.headers.get('Content-Type') ?? '', text);
    if (msg.error) {
      throw new Error(`${msg.error.message} (code ${msg.error.code})`);
    }
    return {result: msg.result, sessionId: nextSession};
  } finally {
    clearTimeout(timer);
  }
}

/** Handshakes with the server and returns its advertised tools. */
export async function listTools(server: McpServer): Promise<McpTool[]> {
  const init = await rpc(
    server,
    'initialize',
    {
      protocolVersion: PROTOCOL_VERSION,
      capabilities: {},
      clientInfo: {name: 'modelmini', version: '0.1.0'},
    },
    null,
  );
  const sessionId = init.sessionId;

  try {
    await rpc(server, 'notifications/initialized', {}, sessionId, true);
  } catch {
    // some servers do not require the notification
  }

  const listed = await rpc(server, 'tools/list', {}, sessionId);
  const tools: any[] = listed.result?.tools ?? [];
  return tools.map(t => ({
    name: String(t.name),
    description: t.description ? String(t.description) : undefined,
  }));
}

/**
 * Reads an mcp.json config. Returns remote servers plus the names of skipped
 * stdio entries (unsupported on Android).
 */
export function parseMcpConfig(raw: string): {
  servers: McpServer[];
  skipped: string[];
} {
  const json = JSON.parse(raw);
  const map = json.mcpServers ?? json.servers ?? json;
  const servers: McpServer[] = [];
  const skipped: string[] = [];

  for (const [name, value] of Object.entries<any>(map ?? {})) {
    if (!value || typeof value !== 'object') {
      continue;
    }
    const url: string | undefined = value.url ?? value.endpoint;
    if (!url) {
      skipped.push(name);
      continue;
    }
    servers.push({
      name,
      url,
      headers: value.headers ?? undefined,
      enabled: value.disabled ? false : true,
    });
  }
  return {servers, skipped};
}
