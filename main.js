/**
 * Context Insights — PI-Desktop plugin process.
 *
 * The panel bridge is read-only, so this process is the only side that touches
 * the host's files: session transcripts and the app database, both read-only.
 * It answers panel channels through `onPanelInvoke` and hands the same numbers
 * to the agent through the `context_report` tool.
 *
 * Nothing is invented. Estimated composition is labelled as an estimate, an
 * unknown context window falls back to a documented default, and a transcript
 * that cannot be parsed is reported instead of silently dropped.
 */

const { readFileSync } = require("node:fs");
const path = require("node:path");

const { HostStore, estimateTokens } = require("./lib/host");
const {
  buildInsights,
  buildSessionDetail,
  formatReport,
  resolveRange,
  currentComposition,
  CATEGORY_KEYS,
} = require("./lib/aggregate");

const CHANNELS = new Set(["ctx.meta", "ctx.insights", "ctx.session", "ctx.sessions", "ctx.preview", "ctx.reveal"]);

let store = null;
let settings = {};
let dataPath = "";
let warmTimer = null;

function log(message) {
  try {
    console.log(`[context-insights] ${message}`);
  } catch {
    /* logging is best effort */
  }
}

function numberSetting(key, fallback, min, max) {
  const value = Number(settings?.[key]);
  if (!Number.isFinite(value)) return fallback;
  return Math.min(max, Math.max(min, value));
}

function fallbackWindow() {
  return numberSetting("contextWindowFallback", 131072, 1024, 8388608);
}

function previewChars() {
  return numberSetting("previewChars", 600, 200, 2000);
}

function previewEnabled() {
  return settings?.showPreview !== false;
}

/** Session metadata + model windows, read together so both views agree. */
function hostMeta() {
  const view = store.sessionMeta();
  if (view instanceof Map) return { index: view, windows: new Map() };
  return { index: view.sessions, windows: view.windows };
}

function findRecord(sessionId) {
  const id = String(sessionId || "").trim();
  if (!id) return null;
  const records = store.transcripts();
  const exact = records.find((record) => record.id === id);
  if (exact) return exact;
  const matches = records.filter((record) => record.id.startsWith(id));
  return matches.length === 1 ? matches[0] : null;
}

function activeId() {
  try {
    const active = pi.session.getActive();
    if (active && typeof active.then === "function") return null;
    return active?.sessionId ? String(active.sessionId) : null;
  } catch {
    return null;
  }
}

async function activeSessionId() {
  try {
    const active = await pi.session.getActive();
    return active?.sessionId ? String(active.sessionId) : null;
  } catch {
    return null;
  }
}

function metaPayload() {
  const { windows } = hostMeta();
  return {
    ok: true,
    pluginId: pi.plugin.getId?.() || "local.context-insights",
    version: (pi.plugin.getManifest?.() || {}).version || "0.0.0",
    hostRoot: store.roots.hostRoot,
    sessionsDir: store.roots.sessionsDir,
    database: Boolean(store.database()),
    modelWindows: windows.size,
    settings: {
      defaultRange: String(settings.defaultRange || "7d"),
      showPreview: previewEnabled(),
      previewChars: previewChars(),
      contextWindowFallback: fallbackWindow(),
    },
    crossPlatformNote: path.sep === "\\" ? "windows" : "posix",
  };
}

function insightsPayload(args) {
  const started = Date.now();
  const { index, windows } = hostMeta();
  const records = store.transcripts();
  const payload = buildInsights({
    records,
    metaIndex: index,
    windows,
    range: args?.range || settings.defaultRange || "7d",
    from: args?.from,
    to: args?.to,
    query: args?.query || "",
    sort: args?.sort || "recent",
    project: args?.project || "all",
    showArchived: args?.showArchived !== false,
    fallbackWindow: fallbackWindow(),
  });
  payload.ok = true;
  payload.scanned = records.length;
  payload.scanMs = Date.now() - started;
  payload.generatedAt = Date.now();
  return payload;
}

function sessionPayload(args) {
  const started = Date.now();
  const record = findRecord(args?.sessionId);
  if (!record) {
    return { ok: false, code: "SESSION_NOT_FOUND", message: "No transcript matches that session id.", scanMs: Date.now() - started };
  }
  const { index, windows } = hostMeta();
  const detail = buildSessionDetail({
    record,
    meta: index.get(record.id) || null,
    windows,
    fallbackWindow: fallbackWindow(),
  });
  detail.ok = true;
  detail.scanMs = Date.now() - started;
  detail.generatedAt = Date.now();
  return detail;
}

function sessionListPayload() {
  const { index, windows } = hostMeta();
  const records = store.transcripts();
  const list = [];
  for (const record of records) {
    const meta = index.get(record.id) || null;
    const last = record.requests.length ? record.requests[record.requests.length - 1] : null;
    list.push({
      id: record.id,
      shortId: record.id.slice(0, 8),
      title: meta?.title || "(untitled session)",
      projectName: meta?.projectName || "",
      model: last?.modelId || meta?.dbModelId || "",
      updatedAt: meta?.updatedAt || record.mtimeMs,
      requests: record.requests.length,
      messages: record.messages,
    });
  }
  list.sort((a, b) => b.updatedAt - a.updatedAt);
  return { ok: true, sessions: list, windows: windows.size };
}

/** Read one message line back out of the transcript, for an on-demand preview. */
function readMessage(file, index) {
  let text = "";
  try {
    text = readFileSync(file, "utf8");
  } catch {
    return null;
  }
  let seen = -1;
  for (const line of text.split(/\r?\n/)) {
    if (!line.trim()) continue;
    let item;
    try {
      item = JSON.parse(line);
    } catch {
      continue;
    }
    if (item.type !== "message") continue;
    seen += 1;
    if (seen === index) return item;
  }
  return null;
}

function truncate(value, limit) {
  const text = String(value || "");
  if (text.length <= limit) return { text, truncated: false, chars: text.length };
  return { text: text.slice(0, limit), truncated: true, chars: text.length };
}

function blockTextOf(block) {
  return typeof block?.text === "string" ? block.text : "";
}

function resultTextOf(block) {
  const parts = [];
  if (Array.isArray(block?.result?.content)) {
    for (const item of block.result.content) if (typeof item?.text === "string") parts.push(item.text);
  }
  if (typeof block?.result?.text === "string") parts.push(block.result.text);
  if (!parts.length && typeof block?.text === "string") parts.push(block.text);
  return parts.join("\n");
}

/**
 * The largest item of one category in the live context, truncated. This is the
 * only path that lets text leave this process, and it needs showPreview.
 */
function previewPayload(args) {
  if (!previewEnabled()) {
    return { ok: false, code: "PREVIEW_DISABLED", message: "Content previews are turned off in the plugin settings." };
  }
  const category = String(args?.category || "");
  if (!CATEGORY_KEYS.includes(category)) {
    return { ok: false, code: "BAD_CATEGORY", message: `Unknown category: ${category}` };
  }
  const record = findRecord(args?.sessionId);
  if (!record) return { ok: false, code: "SESSION_NOT_FOUND", message: "No transcript matches that session id." };
  let from = 0;
  if (record.firstKept) {
    const index = record.ids.indexOf(record.firstKept);
    if (index >= 0) from = index;
  }
  let best = -1;
  let bestTokens = 0;
  const wanted = Number.isInteger(args?.index) ? Number(args.index) : -1;
  if (wanted >= from && record.sizes[wanted]?.[category]) {
    best = wanted;
    bestTokens = record.sizes[wanted][category];
  }
  for (let i = from; best < 0 && i < record.sizes.length; i += 1) {
    const tokens = record.sizes[i]?.[category] || 0;
    if (tokens > bestTokens) {
      bestTokens = tokens;
      best = i;
    }
  }
  if (best < 0) return { ok: true, empty: true, category, at: null, blocks: [] };
  const message = readMessage(record.file, best);
  if (!message) return { ok: false, code: "READ_FAILED", message: "The transcript message could not be read." };
  const limit = previewChars();
  if (category === "system") {
    const raw = message.meta?.modelSystem?.messageJson;
    if (typeof raw === "string" && raw) {
      try {
        const parsed = JSON.parse(raw);
        const parts = [];
        if (typeof parsed?.content === "string" && parsed.content.trim()) parts.push({ label: "content", text: parsed.content });
        for (const [key, value] of Object.entries(parsed?.sections || {})) {
          const text = typeof value === "string" ? value : JSON.stringify(value);
          if (typeof text === "string" && text.trim().length > 40) parts.push({ label: key, text });
        }
        parts.sort((a, b) => b.text.length - a.text.length);
        return {
          ok: true,
          category,
          role: "system",
          at: Date.parse(message.createdAt || "") || 0,
          estimatedTokens: bestTokens,
          sections: parts.length,
          blocks: parts.slice(0, 6).map((part) => ({ kind: "system", tool: part.label, ...truncate(part.text, limit) })),
        };
      } catch {
        /* an unparseable payload falls through to the block walk */
      }
    }
  }
  const blocks = [];
  for (const block of message.blocks || []) {
    if (category === "toolResults" && block?.type === "tool_call") {
      blocks.push({ kind: "toolResult", tool: String(block.name || "tool"), ...truncate(resultTextOf(block), limit) });
      continue;
    }
    if (category === "toolArgs" && block?.type === "tool_call") {
      blocks.push({
        kind: "toolArgs",
        tool: String(block.name || "tool"),
        ...truncate(JSON.stringify(block.args ?? {}, null, 2), limit),
      });
      continue;
    }
    if (category === "attachments" && block?.type === "attachment") {
      blocks.push({
        kind: "attachment",
        tool: String(block.name || "file"),
        text: `${String(block.kind || "file")} ${String(block.mimeType || "")} ${Math.round((Number(block.size) || 0) / 1024)} KiB`,
        truncated: false,
        chars: 0,
      });
      continue;
    }
    if (category === "thinking" && block?.type === "thinking") {
      blocks.push({ kind: "thinking", tool: "", ...truncate(blockTextOf(block), limit) });
      continue;
    }
    if (block?.type === "text" && category !== "toolArgs" && category !== "toolResults" && category !== "attachments") {
      blocks.push({ kind: "text", tool: String(message.role || ""), ...truncate(blockTextOf(block), limit) });
    }
  }
  return {
    ok: true,
    category,
    role: String(message.role || ""),
    at: Date.parse(message.createdAt || "") || 0,
    estimatedTokens: bestTokens,
    blocks: blocks.slice(0, 8),
  };
}

async function onPanelInvoke(channel, payload) {
  if (!CHANNELS.has(channel)) {
    return { ok: false, code: "UNKNOWN_CHANNEL", message: `Unknown channel: ${channel}` };
  }
  if (!store) store = new HostStore(dataPath);
  try {
    switch (channel) {
      case "ctx.meta":
        return metaPayload();
      case "ctx.insights":
        return insightsPayload(payload || {});
      case "ctx.session":
        return sessionPayload(payload || {});
      case "ctx.sessions":
        return sessionListPayload();
      case "ctx.preview":
        return previewPayload(payload || {});
      case "ctx.reveal": {
        const id = String(payload?.sessionId || "");
        const active = id || (await activeSessionId()) || "";
        return { ok: Boolean(active), sessionId: active };
      }
      default:
        return { ok: false, code: "UNKNOWN_CHANNEL", message: `Unknown channel: ${channel}` };
    }
  } catch (error) {
    log(`panel ${channel} failed: ${error instanceof Error ? error.stack : String(error)}`);
    return {
      ok: false,
      code: "PANEL_ERROR",
      message: error instanceof Error ? error.message : String(error),
    };
  }
}

function warmCache() {
  if (!store) return;
  const started = Date.now();
  try {
    const records = store.transcripts();
    log(`warm scan: ${records.length} transcripts in ${Date.now() - started} ms`);
  } catch (error) {
    log(`warm scan failed: ${error instanceof Error ? error.message : String(error)}`);
  }
}

async function onLoad() {
  settings = (await pi.plugin.getSettings()) || {};
  dataPath = await pi.plugin.getDataPath();
  store = new HostStore(dataPath);

  await pi.commands.register({
    id: "context-insights.open",
    title: "Context Insights: Open insights page",
    keywords: ["context", "insights", "tokens", "上下文", "洞察", "用量"],
    run: async () => {
      await pi.ui.openPanel();
    },
  });

  await pi.commands.register({
    id: "context-insights.session",
    title: "Context Insights: Open this session's context",
    keywords: ["context", "session", "上下文", "会话"],
    run: async () => {
      const id = await activeSessionId();
      if (!id) {
        await pi.ui.showToast("No active session to inspect.");
        return;
      }
      const detail = sessionPayload({ sessionId: id });
      if (!detail?.ok) {
        await pi.ui.showToast("This session has no transcript yet.");
        return;
      }
      await pi.ui.openPanel();
      await pi.ui.showToast(
        `${detail.session.shortId} · ${Math.round(detail.session.contextTokens).toLocaleString()} / ${Math.round(
          detail.session.contextWindow,
        ).toLocaleString()} tokens (${(detail.session.pressure * 100).toFixed(1)}%)`,
      );
    },
  });
  await pi.commands.register({
    id: "context-insights.view",
    title: "Context Insights: Open sidebar view",
    keywords: ["context", "sidebar", "view", "上下文", "侧边", "侧栏"],
    run: async () => {
      await pi.ui.revealView({ viewId: "context" });
    },
  });


  await pi.agent.registerTool({
    name: "context_report",
    description:
      "Report PI-Desktop context use from the same aggregation the Context Insights panel shows: billed tokens, cache hit rate, cost, context pressure, composition split, tool call counts, command executions, subagent roster and compaction events. Returns numbers and names, never message text.",
    risk: "low",
    schema: {
      type: "object",
      properties: {
        scope: { type: "string", enum: ["active", "session", "all"] },
        sessionId: { type: "string" },
        since: { type: "string" },
        groupBy: { type: "string", enum: ["tool", "file", "command", "agent", "session", "project", "skill"] },
        limit: { type: "number" },
      },
    },
    execute: async (args) => {
      const scope = String(args?.scope || "active");
      const groupBy = String(args?.groupBy || "tool");
      const limit = Math.min(25, Math.max(1, Number(args?.limit) || 10));
      if (!store) store = new HostStore(dataPath);
      if (scope === "all") {
        const since = args?.since ? Date.parse(String(args.since)) : NaN;
        const custom = Number.isFinite(since);
        const payload = insightsPayload({
          range: custom ? "custom" : settings.defaultRange || "7d",
          from: custom ? since : undefined,
          to: custom ? Date.now() : undefined,
          query: "",
          sort: "recent",
        });
        return { ok: true, scope: "all", text: formatReport(payload, groupBy === "all" ? "session" : groupBy, limit) };
      }
      let sessionId = String(args?.sessionId || "");
      if (!sessionId) sessionId = (await activeSessionId()) || "";
      if (!sessionId) return { ok: false, code: "NO_SESSION", text: "No session id given and no active session." };
      const detail = sessionPayload({ sessionId });
      if (!detail?.ok) return { ok: false, code: detail?.code || "SESSION_NOT_FOUND", text: detail?.message || "Session not found." };
      return { ok: true, scope: "session", sessionId: detail.session.id, text: formatReport(detail, groupBy, limit) };
    },
  });

  if (warmTimer) clearTimeout(warmTimer);
  warmTimer = setTimeout(warmCache, 1500);
  if (typeof warmTimer.unref === "function") warmTimer.unref();
  log(`loaded ${metaPayload().version} (${store.roots.hostRoot})`);
}

async function onUnload() {
  if (warmTimer) clearTimeout(warmTimer);
  warmTimer = null;
  store = null;
  try {
    await pi.commands.unregister("context-insights.open");
    await pi.commands.unregister("context-insights.session");
    await pi.commands.unregister("context-insights.view");
    await pi.agent.unregisterTool("context_report");
  } catch {
    /* the host unloads the whole process anyway */
  }
}

module.exports = { onLoad, onUnload, onPanelInvoke, __internals: { previewPayload, sessionPayload, insightsPayload, estimateTokens, resolveRange, currentComposition } };
