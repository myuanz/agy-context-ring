#!/usr/bin/env node
/**
 * Antigravity Context Ring Sidecar
 *
 * Connects to Antigravity 2.0's CDP debugging port (e.g. launched via `antigravity-hans --app`),
 * injects a compact circular context-usage ring next to the model selector in the main chat UI,
 * and serves live token stats via CDP Runtime.addBinding reusing `../context_panel/analyzer.mjs`.
 *
 * Writes runtime connection status to `~/.gemini/antigravity/sidecar_data/agy-context-ring/ring_status.json`
 * so the companion Context side-pane panel can display a gentle notice when CDP is unavailable.
 */

import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  ID_RE,
  analyzeConversation,
  resolveConversationAppData,
} from '../context_panel/analyzer.mjs';

const __dirname = dirname(fileURLToPath(import.meta.url));
const INJECTED_JS_PATH = join(__dirname, 'injected.js');
const STATUS_DIR = join(homedir(), '.gemini/antigravity/sidecar_data/agy-context-ring');
const STATUS_FILE = join(STATUS_DIR, 'ring_status.json');

// ---------- CLI args ----------
const args = process.argv.slice(2);
let explicitPort = process.env.CDP_PORT ? Number(process.env.CDP_PORT) : null;
let removeMode = false;

for (let i = 0; i < args.length; i++) {
  const a = args[i];
  if (a === '--port' || a === '-p') {
    explicitPort = Number(args[++i]);
  } else if (a.startsWith('--port=')) {
    explicitPort = Number(a.slice('--port='.length));
  } else if (a === '--remove' || a === '--uninstall') {
    removeMode = true;
  }
}

// ---------- Status Reporting ----------
let lastWrittenStatus = '';

function writeRingStatus(status, extra = {}) {
  const payload = {
    status, // 'connected' | 'no_cdp' | 'waiting' | 'stopped'
    pid: process.pid,
    updatedAt: Date.now(),
    ...extra,
  };
  const sig = `${status}|${extra.port || ''}|${extra.reason || ''}`;
  try {
    mkdirSync(STATUS_DIR, { recursive: true });
    writeFileSync(STATUS_FILE, JSON.stringify(payload, null, 2));
    lastWrittenStatus = sig;
  } catch {
    // ignore fs errors
  }
}

// ---------- CDP Port Discovery ----------
function getDevToolsPortFile() {
  if (process.env.AGY_PROFILE_DIR) {
    return join(process.env.AGY_PROFILE_DIR, 'DevToolsActivePort');
  }
  const home = homedir();
  if (process.platform === 'darwin') {
    return join(home, 'Library/Application Support/Antigravity/DevToolsActivePort');
  }
  if (process.platform === 'win32') {
    return join(process.env.APPDATA || join(home, 'AppData/Roaming'), 'Antigravity/DevToolsActivePort');
  }
  return join(process.env.XDG_CONFIG_HOME || join(home, '.config'), 'Antigravity/DevToolsActivePort');
}

function detectCdpPort() {
  if (explicitPort && Number.isFinite(explicitPort)) {
    return { port: explicitPort, explicit: true };
  }
  try {
    const text = readFileSync(getDevToolsPortFile(), 'utf8');
    const port = Number(text.split(/\r?\n/)[0]?.trim());
    if (Number.isInteger(port) && port >= 1 && port <= 65535) {
      return { port, explicit: false };
    }
  } catch {
    // ignore if DevToolsActivePort is missing or unreadable
  }
  return { port: null, explicit: false };
}

async function findMainTarget(port) {
  const res = await fetch(`http://127.0.0.1:${port}/json/list`, {
    signal: AbortSignal.timeout(2000),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const targets = await res.json();
  return targets.find(
    (t) =>
      t.type === 'page' &&
      typeof t.url === 'string' &&
      /^https?:\/\/(127\.0\.0\.1|localhost):\d+\//.test(t.url) &&
      t.webSocketDebuggerUrl
  );
}

// ---------- Snapshot Builder ----------
const CATEGORY_META = [
  ['toolCalls', '工具调用', '#0ea5e9'],
  ['agentResponses', '模型回复', '#8b5cf6'],
  ['messages', '用户消息', '#10b981'],
  ['systemTools', '系统工具', '#6366f1'],
  ['systemPrompt', '系统提示', '#64748b'],
  ['mcpTools', 'MCP 工具', '#f59e0b'],
  ['rulesFiles', '规则与记忆', '#ec4899'],
  ['skills', '技能', '#14b8a6'],
  ['mcpInstructions', 'MCP 说明', '#f97316'],
  ['customAgents', '自定义代理', '#a855f7'],
  ['systemMessages', '系统消息', '#94a3b8'],
  ['checkpointBuffer', '压缩缓冲', '#eab308'],
];

async function getContextSummary(conversationId, lastEtag = '') {
  if (!conversationId || !ID_RE.test(conversationId)) {
    return { found: false, conversationId: conversationId || null };
  }

  const appData = resolveConversationAppData(conversationId);
  if (!appData) {
    return { found: false, conversationId };
  }

  const snap = await analyzeConversation(appData, conversationId, {});
  if (!snap || !snap.found) {
    return { found: false, conversationId };
  }

  const etag = [
    conversationId,
    snap.contextLimit,
    snap.model?.id || '',
    snap.transcriptStats?.mtime || 0,
    snap.transcriptStats?.size || 0,
    snap.stepCount || 0,
    snap.compaction?.count || 0,
    snap.usedTokens || 0,
  ].join('|');

  if (lastEtag && lastEtag === etag) {
    return { found: true, unchanged: true, conversationId, etag };
  }

  const used = Number(snap.usedTokens) || 0;
  const limit = Number(snap.contextLimit) || 1048576;
  const pct = limit > 0 ? (used / limit) * 100 : 0;

  const categories = CATEGORY_META.map(([key, label, color]) => ({
    key,
    label,
    color,
    tokens: Number(snap.categories?.[key]) || 0,
  }))
    .filter((c) => c.tokens > 0)
    .sort((a, b) => b.tokens - a.tokens);

  return {
    found: true,
    conversationId,
    etag,
    usedTokens: used,
    contextLimit: limit,
    remainingTokens: Math.max(0, limit - used),
    pct,
    modelName: snap.model?.displayName || snap.model?.name || snap.model?.id || '',
    stepCount: snap.stepCount || 0,
    compactionCount: snap.compaction?.count || 0,
    cache: {
      lastTurnRate: snap.cache?.lastTurnRate ?? null,
      cumulativeRate: snap.cache?.cumulativeRate ?? null,
    },
    categories: categories.slice(0, 5),
  };
}

// ---------- Minimal CDP Client ----------
class CdpClient {
  constructor(wsUrl) {
    this.wsUrl = wsUrl;
    this.ws = null;
    this.nextId = 1;
    this.pending = new Map();
    this.listeners = new Map();
  }

  async connect() {
    this.ws = new WebSocket(this.wsUrl);
    await new Promise((resolve, reject) => {
      this.ws.addEventListener('open', resolve, { once: true });
      this.ws.addEventListener('error', (err) => reject(err.error || new Error('WebSocket error')), {
        once: true,
      });
    });

    this.ws.addEventListener('message', (event) => {
      let msg;
      try {
        msg = JSON.parse(event.data);
      } catch {
        return;
      }
      if (msg.id && this.pending.has(msg.id)) {
        const { resolve, reject } = this.pending.get(msg.id);
        this.pending.delete(msg.id);
        if (msg.error) reject(new Error(msg.error.message || JSON.stringify(msg.error)));
        else resolve(msg.result);
      } else if (msg.method) {
        const handlers = this.listeners.get(msg.method);
        if (handlers) {
          for (const fn of handlers) fn(msg.params || {});
        }
      }
    });

    this.ws.addEventListener('close', () => {
      for (const { reject } of this.pending.values()) {
        reject(new Error('CDP connection closed'));
      }
      this.pending.clear();
      const handlers = this.listeners.get('__close');
      if (handlers) {
        for (const fn of handlers) fn();
      }
    });
  }

  on(event, fn) {
    if (!this.listeners.has(event)) this.listeners.set(event, new Set());
    this.listeners.get(event).add(fn);
  }

  send(method, params = {}) {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) {
      return Promise.reject(new Error('CDP socket not open'));
    }
    const id = this.nextId++;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }

  close() {
    try {
      this.ws?.close();
    } catch {
      // ignore
    }
  }
}

// ---------- Injection Lifecycle ----------
async function injectScript(cdp) {
  const code = readFileSync(INJECTED_JS_PATH, 'utf8');
  const res = await cdp.send('Runtime.evaluate', {
    expression: code,
    returnByValue: true,
  });
  if (res?.exceptionDetails) {
    throw new Error(res.exceptionDetails.exception?.description || res.exceptionDetails.text);
  }
}

async function attachToTarget(target, port) {
  const cdp = new CdpClient(target.webSocketDebuggerUrl);
  await cdp.connect();

  if (removeMode) {
    await cdp.send('Runtime.evaluate', {
      expression: 'window.__agyContextRingCleanup && window.__agyContextRingCleanup();',
      returnByValue: true,
    });
    console.log('[context-ring] 已从当前 Antigravity 窗口移除环形指示器。');
    cdp.close();
    process.exit(0);
  }

  await cdp.send('Runtime.enable');
  await cdp.send('Page.enable');
  await cdp.send('Runtime.addBinding', { name: '__agyContextRingRequest' });

  cdp.on('Runtime.bindingCalled', async (params) => {
    if (params.name !== '__agyContextRingRequest') return;
    let req;
    try {
      req = JSON.parse(params.payload);
    } catch {
      return;
    }
    let response;
    try {
      const data = await getContextSummary(req.conversationId, req.etag);
      response = { requestId: req.requestId, ok: true, data };
    } catch (err) {
      response = { requestId: req.requestId, ok: false, error: err?.message || String(err) };
    }
    try {
      await cdp.send('Runtime.evaluate', {
        expression: `window.__agyContextRingDeliver && window.__agyContextRingDeliver(${JSON.stringify(response)});`,
      });
    } catch {
      // socket may have closed
    }
  });

  cdp.on('Page.loadEventFired', async () => {
    try {
      await cdp.send('Runtime.addBinding', { name: '__agyContextRingRequest' });
      await injectScript(cdp);
      writeRingStatus('connected', { port });
      console.log('[context-ring] 页面重载后已重新注入。');
    } catch (err) {
      console.error('[context-ring] 重载注入失败:', err.message);
    }
  });

  await injectScript(cdp);
  writeRingStatus('connected', { port });
  console.log(`[context-ring] 已注入到 Antigravity 主窗口 (port=${port}, target=${target.id})`);

  return cdp;
}

// ---------- Main Loop ----------
let activeCdp = null;
let shuttingDown = false;

async function shutdown() {
  if (shuttingDown) return;
  shuttingDown = true;
  writeRingStatus('stopped');
  if (activeCdp) {
    try {
      await activeCdp.send('Runtime.evaluate', {
        expression: 'window.__agyContextRingCleanup && window.__agyContextRingCleanup();',
      });
    } catch {
      // ignore
    }
    activeCdp.close();
  }
  process.exit(0);
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);

// Periodic heartbeat while connected so context_panel knows sidecar is alive
const heartbeat = setInterval(() => {
  if (activeCdp && !shuttingDown) {
    const { port } = detectCdpPort();
    writeRingStatus('connected', { port: port || explicitPort || 58321 });
  }
}, 5000);
heartbeat.unref();

async function run() {
  let lastLog = 0;

  while (!shuttingDown) {
    const detected = detectCdpPort();
    const port = detected.port;

    if (!port) {
      writeRingStatus('no_cdp', { reason: 'missing_remote_debugging_port' });
      if (Date.now() - lastLog > 30000) {
        console.log(
          '[context-ring] 未检测到 --remote-debugging-port，静默等待中（请使用 antigravity-hans --app 或携带 --remote-debugging-port 启动）。'
        );
        lastLog = Date.now();
      }
      await new Promise((r) => setTimeout(r, 4000));
      continue;
    }

    try {
      const target = await findMainTarget(port);
      if (!target) {
        writeRingStatus('waiting', { port, reason: 'main_window_not_ready' });
        await new Promise((r) => setTimeout(r, 1500));
        continue;
      }

      activeCdp = await attachToTarget(target, port);

      await new Promise((resolve) => {
        activeCdp.on('__close', resolve);
      });
      activeCdp = null;
      if (!shuttingDown) {
        writeRingStatus('waiting', { port, reason: 'disconnected' });
        console.log('[context-ring] 与 Antigravity 的连接已断开，等待重连...');
      }
    } catch (err) {
      if (removeMode) {
        console.error(`[context-ring] 无法连接到 CDP 127.0.0.1:${port}: ${err.message}`);
        process.exit(1);
      }
      writeRingStatus('no_cdp', { port, reason: err?.message || 'cdp_unreachable' });
      if (Date.now() - lastLog > 30000) {
        console.log(`[context-ring] 等待 CDP 127.0.0.1:${port} 就绪 (${err.message})...`);
        lastLog = Date.now();
      }
      await new Promise((r) => setTimeout(r, 3000));
    }
  }
}

run();
