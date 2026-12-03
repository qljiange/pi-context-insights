/**
 * Transcript records + host database → the payloads the panel and the agent
 * tool read. Everything here is arithmetic on numbers, names and paths.
 *
 * Token volumes come from one source only: the usage the host recorded on each
 * model request. Turn rows in the database are used for turn counts and running
 * state, never added to the same totals twice.
 */

const { estimateTokens } = require("./host");

const CATEGORY_KEYS = [
  "system",
  "toolDefs",
  "user",
  "injectedContext",
  "skillInjections",
  "toolCalls",
  "thinking",
  "assistant",
];

const CATEGORY_LABELS = {
  system: { en: "System prompt", zh: "系统提示词" },
  toolDefs: { en: "Tool definitions", zh: "工具定义" },
  user: { en: "User messages", zh: "用户消息" },
  injectedContext: { en: "Injected context", zh: "注入内容" },
  skillInjections: { en: "Skill injections", zh: "技能注入" },
  toolCalls: { en: "Tool calls", zh: "工具调用" },
  thinking: { en: "Reasoning", zh: "模型思考" },
  assistant: { en: "Replies", zh: "模型回复" },
};

function emptyComposition() {
  const out = {};
  for (const key of CATEGORY_KEYS) out[key] = 0;
  return out;
}

/** Composition of the context window as it stands now, i.e. after the last compaction. */
function currentComposition(record) {
  const sums = emptyComposition();
  let from = 0;
  if (record.firstKept) {
    const index = record.ids.indexOf(record.firstKept);
    if (index >= 0) from = index;
  }
  for (let i = from; i < record.sizes.length; i += 1) {
    const sizes = record.sizes[i];
    if (!sizes) continue;
    for (const key of CATEGORY_KEYS) sums[key] += sizes[key] || 0;
  }
  return sums;
}

/** Item counts per category, so the browser can say "338 items". */
function compositionCounts(record, from = 0) {
  const counts = {
    system: 0,
    toolDefs: record.toolDefCount || 0,
    user: 0,
    injectedContext: 0,
    skillInjections: 0,
    toolCalls: 0,
    thinking: 0,
    assistant: 0,
  };
  for (let i = from; i < record.sizes.length; i += 1) {
    const sizes = record.sizes[i];
    if (!sizes) continue;
    const blocks = record.blockCounts?.[i];
    const role = record.roles?.[i];
    if (sizes.system > 0) counts.system += 1;
    if (sizes.injectedContext > 0) counts.injectedContext += 1;
    if (sizes.skillInjections > 0) counts.skillInjections += 1;
    if (role === "user" && sizes.user > 0) counts.user += 1;
    if (role === "assistant" && sizes.assistant > 0) counts.assistant += 1;
    if (blocks?.thinking) counts.thinking += blocks.thinking;
    if (blocks?.toolCall) counts.toolCalls += blocks.toolCall;
  }
  return counts;
}

/** Composition of one slice of the transcript, used for the previous-step view. */
function compositionBetween(record, from, to) {
  const sums = emptyComposition();
  const end = Math.max(from, Math.min(to, record.sizes.length));
  for (let i = from; i < end; i += 1) {
    const sizes = record.sizes[i];
    if (!sizes) continue;
    for (const key of CATEGORY_KEYS) sums[key] += sizes[key] || 0;
  }
  return sums;
}

function compositionArray(composition) {
  const entries = CATEGORY_KEYS.map((key) => ({
    key,
    label: CATEGORY_LABELS[key],
    tokens: Math.max(0, Math.round(composition?.[key] || 0)),
  }));
  const total = entries.reduce((sum, entry) => sum + entry.tokens, 0);
  return entries.map((entry) => ({ ...entry, share: total ? entry.tokens / total : 0 }));
}

/** Scale an estimated composition so its total matches the measured prompt size. */
function scaleComposition(composition, actualTokens) {
  const scaled = emptyComposition();
  const estimated = CATEGORY_KEYS.reduce((sum, key) => sum + (composition?.[key] || 0), 0);
  if (!estimated || !actualTokens) return composition ? { ...scaled, ...composition } : scaled;
  const factor = actualTokens / estimated;
  for (const key of CATEGORY_KEYS) scaled[key] = Math.round((composition[key] || 0) * factor);
  return scaled;
}

function mainRequests(record) {
  return record.requests.filter((request) => !request.agent);
}

function lastMainRequest(record) {
  const list = mainRequests(record);
  return list.length ? list[list.length - 1] : record.requests[record.requests.length - 1] || null;
}

function windowFor(windows, providerId, modelId, fallback) {
  if (!windows) return Number(fallback) || 0;
  return (
    windows.get(`${providerId}\u0000${modelId}`) ||
    windows.get(`\u0000${modelId}`) ||
    Number(fallback) ||
    0
  );
}

function cacheHitRate(input, cacheRead) {
  const total = (Number(input) || 0) + (Number(cacheRead) || 0);
  return total ? (Number(cacheRead) || 0) / total : 0;
}

function dayKey(ms) {
  const date = new Date(ms);
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${date.getFullYear()}-${month}-${day}`;
}

function startOfDay(ms) {
  const date = new Date(ms);
  date.setHours(0, 0, 0, 0);
  return date.getTime();
}

/** Timing split. Model and tool time are measured; the rest is the gap. */
function timingOf(record, activeMs) {
  const timing = record.timing || { modelMs: 0, toolMs: 0, outputTokens: 0, reasoningTokens: 0, blocks: 0 };
  const modelMs = Math.max(0, timing.modelMs);
  const toolMs = Math.max(0, timing.toolMs);
  // Turn durations are real active time; the transcript span includes idle days.
  const wallMs = Math.max(0, Number(activeMs) || 0) || Math.max(0, (timing.lastAt || 0) - (timing.firstAt || 0));
  const otherMs = Math.max(0, wallMs - modelMs - toolMs);
  const generated = (timing.outputTokens || 0) + (timing.reasoningTokens || 0);
  const thinkingShare = generated ? (timing.reasoningTokens || 0) / generated : 0;
  let thinkingBlocks = 0;
  let replyBlocks = 0;
  let toolArgBlocks = 0;
  for (const blocks of record.blockCounts || []) {
    if (!blocks) continue;
    thinkingBlocks += blocks.thinking || 0;
    replyBlocks += blocks.text || 0;
    toolArgBlocks += blocks.toolCall || 0;
  }
  return {
    modelMs,
    thinkingMs: Math.round(modelMs * thinkingShare),
    replyMs: Math.round(modelMs * (1 - thinkingShare)),
    toolMs,
    otherMs,
    wallMs,
    modelCalls: record.requests.length,
    toolCalls: [...record.tools.values()].reduce((sum, stat) => sum + stat.count, 0),
    blocks: timing.blocks || 0,
    thinkingBlocks,
    replyBlocks,
    toolArgBlocks,
    outputTokens: timing.outputTokens || 0,
    outputSpeed: modelMs ? (timing.outputTokens || 0) / (modelMs / 1000) : 0,
  };
}

function resolveRange(range, from, to, now) {
  const at = now || Date.now();
  const preset = String(range || "7d");
  if (preset === "custom" && Number.isFinite(Number(from)) && Number.isFinite(Number(to))) {
    return { key: "custom", since: Number(from), until: Number(to) + 1 };
  }
  switch (preset) {
    case "today":
      return { key: "today", since: startOfDay(at), until: at + 1 };
    case "30d":
      return { key: "30d", since: at - 30 * 24 * 60 * 60 * 1000, until: at + 1 };
    case "all":
      return { key: "all", since: 0, until: at + 1 };
    case "7d":
    default:
      return { key: "7d", since: at - 7 * 24 * 60 * 60 * 1000, until: at + 1 };
  }
}

/** Totals over the requests that fall inside the window. */
function totalsInRange(record, since, until) {
  let input = 0;
  let output = 0;
  let cacheRead = 0;
  let cost = 0;
  let requests = 0;
  let failures = 0;
  for (const request of record.requests) {
    if (request.at < since || request.at >= until) continue;
    requests += 1;
    input += request.input;
    output += request.output;
    cacheRead += request.cacheRead;
    cost += request.cost;
    if (request.error) failures += 1;
  }
  return { input, output, cacheRead, cost, requests, failures };
}

function toolRows(record) {
  const rows = [];
  for (const stat of record.tools.values()) {
    rows.push({
      name: stat.name,
      count: stat.count,
      errors: stat.errors,
      avgMs: stat.count ? Math.round(stat.ms / stat.count) : 0,
      resultTokens: stat.resultTokens,
    });
  }
  return rows.sort((a, b) => b.count - a.count);
}

function fileRows(record) {
  return [...record.files.values()].map((file) => ({ ...file }));
}

function commandRows(record) {
  const byProgram = new Map();
  for (const command of record.commands) {
    const entry = byProgram.get(command.program) || { program: command.program, count: 0, errors: 0, ms: 0 };
    entry.count += 1;
    if (command.status === "error") entry.errors += 1;
    entry.ms += command.ms;
    byProgram.set(command.program, entry);
  }
  return [...byProgram.values()].sort((a, b) => b.count - a.count);
}

function agentRows(record) {
  return [...record.agents.values()]
    .map((agent) => ({
      name: agent.name,
      requests: agent.requests,
      input: agent.input,
      output: agent.output,
      reasoning: agent.reasoning,
      cacheRead: agent.cacheRead,
      cost: agent.cost,
      firstAt: agent.firstAt,
      lastAt: agent.lastAt,
      status: agent.status,
      durationMs: Math.max(0, agent.lastAt - agent.firstAt),
    }))
    .sort((a, b) => b.input + b.output - (a.input + a.output));
}

function fileTotals(rows) {
  const totals = { read: 0, written: 0, searched: 0, added: 0, removed: 0, files: rows.length };
  for (const row of rows) {
    totals.read += row.read;
    totals.written += row.written;
    totals.searched += row.searched;
    totals.added += row.added;
    totals.removed += row.removed;
  }
  return totals;
}

/** One record → the card the insights page draws and the session header shows. */
function sessionSummary(record, meta, windows, fallbackWindow, now) {
  const requests = record.requests;
  let input = 0;
  let output = 0;
  let cacheRead = 0;
  let cost = 0;
  let failures = 0;
  for (const request of requests) {
    input += request.input;
    output += request.output;
    cacheRead += request.cacheRead;
    cost += request.cost;
    if (request.error) failures += 1;
  }
  const last = lastMainRequest(record);
  // The host reports uncached input and cache read separately; the prompt is both.
  const contextTokens = last ? last.input + last.cacheRead : 0;
  const contextWindow = windowFor(windows, last?.providerId, last?.modelId, fallbackWindow);
  const composition = scaleComposition(currentComposition(record), contextTokens);
  const timing = timingOf(record, meta?.turns?.activeMs);
  const updatedAt = meta?.updatedAt || record.mtimeMs || (requests.length ? requests[requests.length - 1].at : 0);
  return {
    id: record.id,
    shortId: record.id.slice(0, 8),
    title: meta?.title || "(untitled session)",
    projectName: meta?.projectName || "",
    projectPath: meta?.projectPath || "",
    providerName: meta?.providerName || "",
    model: last?.modelId || meta?.dbModelId || "",
    createdAt: meta?.createdAt || record.createdAt || 0,
    updatedAt,
    active: Boolean(now && now - updatedAt < 5 * 60 * 1000),
    archived: Boolean(meta?.archived),
    messages: record.messages,
    turns: meta?.turns?.turns || 0,
    steps: mainRequests(record).length,
    runningTurns: meta?.turns?.running || 0,
    requests: requests.length,
    mainRequests: mainRequests(record).length,
    subagentRequests: requests.length - mainRequests(record).length,
    toolCalls: timing.toolCalls,
    failures,
    tokens: { input, output, cacheRead, total: input + output },
    cost,
    cacheHitRate: cacheHitRate(input, cacheRead),
    contextTokens,
    contextWindow,
    pressure: contextWindow ? Math.min(1, contextTokens / contextWindow) : 0,
    composition,
    compositionBreakdown: compositionArray(composition),
    timing,
    lastMessage: record.lastMessage,
    compactions: record.compactions.length,
    errors: record.errors.length,
    agents: record.agents.size,
    commands: record.commands.length,
    attachments: record.attachments,
    files: fileTotals(fileRows(record)),
    parseError: record.parseError,
  };
}

function sessionMatches(summary, query) {
  const needle = String(query || "").trim().toLowerCase();
  if (!needle) return true;
  return [
    summary.title,
    summary.projectName,
    summary.projectPath,
    summary.model,
    summary.id,
    summary.shortId,
    summary.lastMessage?.text || "",
  ]
    .join(" ")
    .toLowerCase()
    .includes(needle);
}

function activeInRange(summary, since, until) {
  if (since <= 0 && until >= Date.now() + 1) return true;
  return summary.updatedAt >= since && summary.updatedAt < until + 60 * 1000;
}

function buildInsights({
  records,
  metaIndex,
  windows,
  range,
  from,
  to,
  query,
  sort,
  project,
  showArchived,
  fallbackWindow,
  now,
}) {
  const at = now || Date.now();
  const window = resolveRange(range, from, to, at);
  const summaries = [];
  for (const record of records) {
    const meta = metaIndex.get(record.id) || null;
    const summary = sessionSummary(record, meta, windows, fallbackWindow, at);
    summary.composition = currentComposition(record);
    summaries.push(summary);
  }
  const inRange = summaries.filter((summary) => activeInRange(summary, window.since, window.until));

  const kpi = {
    sessions: inRange.length,
    archived: inRange.filter((summary) => summary.archived).length,
    requests: 0,
    tokensIn: 0,
    tokensOut: 0,
    cacheRead: 0,
    cost: 0,
    pricedSessions: 0,
    turns: 0,
    steps: 0,
    toolCalls: 0,
    toolMs: 0,
    modelCalls: 0,
    modelMs: 0,
    activeMs: 0,
    failures: 0,
    blocks: 0,
  };
  const daily = new Map();
  const tools = new Map();
  const commands = new Map();
  const fileAgg = new Map();
  const projects = new Map();
  const skills = new Map();
  const fileTotalsAll = { read: 0, written: 0, searched: 0, added: 0, removed: 0, files: 0 };
  const composition = emptyComposition();
  const byId = new Map(records.map((record) => [record.id, record]));

  for (const summary of inRange) {
    const record = byId.get(summary.id);
    if (!record) continue;
    const totals = totalsInRange(record, window.since, window.until);
    kpi.requests += totals.requests;
    kpi.tokensIn += totals.input;
    kpi.tokensOut += totals.output;
    kpi.cacheRead += totals.cacheRead;
    kpi.cost += totals.cost;
    if (summary.cost > 0) kpi.pricedSessions += 1;
    kpi.failures += totals.failures;
    kpi.turns += summary.turns;
    kpi.steps += summary.steps;
    kpi.toolCalls += summary.toolCalls;
    kpi.toolMs += summary.timing.toolMs;
    kpi.modelCalls += summary.timing.modelCalls;
    kpi.modelMs += summary.timing.modelMs;
    kpi.activeMs += summary.timing.wallMs;
    kpi.blocks += summary.timing.blocks;

    for (const request of record.requests) {
      if (request.at < window.since || request.at >= window.until) continue;
      const key = dayKey(request.at);
      const bucket = daily.get(key) || { day: key, tokensIn: 0, tokensOut: 0, cost: 0, sessions: new Set(), activeMs: 0 };
      bucket.tokensIn += request.input;
      bucket.tokensOut += request.output;
      bucket.cost += request.cost;
      bucket.sessions.add(record.id);
      daily.set(key, bucket);
    }
    for (const [key, stat] of record.tools) {
      const entry = tools.get(key) || { name: key, count: 0, errors: 0, ms: 0, resultTokens: 0 };
      entry.count += stat.count;
      entry.errors += stat.errors;
      entry.ms += stat.ms;
      entry.resultTokens += stat.resultTokens;
      tools.set(key, entry);
    }
    for (const entry of commandRows(record)) {
      const bucket = commands.get(entry.program) || { program: entry.program, count: 0, errors: 0 };
      bucket.count += entry.count;
      bucket.errors += entry.errors;
      commands.set(entry.program, bucket);
    }
    for (const row of fileRows(record)) {
      const entry = fileAgg.get(row.path) || { path: row.path, read: 0, written: 0, searched: 0, added: 0, removed: 0 };
      entry.read += row.read;
      entry.written += row.written;
      entry.searched += row.searched;
      entry.added += row.added;
      entry.removed += row.removed;
      fileAgg.set(row.path, entry);
    }
    const fileSum = fileTotals(fileRows(record));
    fileTotalsAll.read += fileSum.read;
    fileTotalsAll.written += fileSum.written;
    fileTotalsAll.searched += fileSum.searched;
    fileTotalsAll.added += fileSum.added;
    fileTotalsAll.removed += fileSum.removed;
    fileTotalsAll.files += fileSum.files;

    const projectKey = summary.projectName || "(no project)";
    const projectEntry = projects.get(projectKey) || {
      name: projectKey,
      path: summary.projectPath || "",
      sessions: 0,
      tokens: 0,
      cost: 0,
    };
    projectEntry.sessions += 1;
    projectEntry.tokens += summary.tokens.total;
    projectEntry.cost += summary.cost;
    projects.set(projectKey, projectEntry);

    for (const [name, count] of record.skills) skills.set(name, (skills.get(name) || 0) + count);

    const recordComposition = summary.composition || emptyComposition();
    const estimated = CATEGORY_KEYS.reduce((sum, key) => sum + recordComposition[key], 0);
    const factor = estimated && summary.contextTokens ? summary.contextTokens / estimated : 0;
    for (const key of CATEGORY_KEYS) composition[key] += Math.round(recordComposition[key] * factor);
  }

  const days = [];
  const dayCount = window.key === "today" ? 1 : window.key === "30d" ? 30 : 7;
  for (let offset = dayCount - 1; offset >= 0; offset -= 1) {
    const day = dayKey(at - offset * 24 * 60 * 60 * 1000);
    const bucket = daily.get(day);
    days.push({
      day,
      tokensIn: bucket?.tokensIn || 0,
      tokensOut: bucket?.tokensOut || 0,
      cost: bucket?.cost || 0,
      sessions: bucket ? bucket.sessions.size : 0,
    });
  }

  const heatmap = [];
  const heatStart = startOfDay(at - 55 * 24 * 60 * 60 * 1000);
  for (let i = 0; i < 56; i += 1) {
    const day = dayKey(heatStart + i * 24 * 60 * 60 * 1000);
    const bucket = daily.get(day);
    heatmap.push({
      day,
      tokens: bucket ? bucket.tokensIn + bucket.tokensOut : 0,
      sessions: bucket ? bucket.sessions.size : 0,
    });
  }

  const filtered = inRange.filter((summary) => {
    if (!showArchived && summary.archived) return false;
    if (project && project !== "all" && (summary.projectName || "(no project)") !== project) return false;
    return sessionMatches(summary, query);
  });
  const cards = filtered
    .sort((a, b) => {
      if (sort === "tokens") return b.tokens.total - a.tokens.total;
      if (sort === "context") return b.contextTokens - a.contextTokens;
      return b.updatedAt - a.updatedAt;
    })
    .slice(0, 400)
    // Cards carry the composition numbers; the panel derives the shares itself.
    .map((summary) => {
      const { compositionBreakdown, ...card } = summary;
      return card;
    });

  const wallMs = kpi.modelMs + kpi.toolMs > 0 ? Math.max(kpi.modelMs + kpi.toolMs, kpi.activeMs) : kpi.activeMs;
  return {
    range: { key: window.key, since: window.since, until: window.until },
    kpi: {
      ...kpi,
      totalTokens: kpi.tokensIn + kpi.tokensOut,
      cacheHitRate: cacheHitRate(kpi.tokensIn, kpi.cacheRead),
      outputSpeed: kpi.modelMs ? kpi.tokensOut / (kpi.modelMs / 1000) : 0,
    },
    timing: {
      modelMs: kpi.modelMs,
      toolMs: kpi.toolMs,
      otherMs: Math.max(0, wallMs - kpi.modelMs - kpi.toolMs),
      wallMs,
      modelCalls: kpi.modelCalls,
      toolCalls: kpi.toolCalls,
      blocks: kpi.blocks,
      outputSpeed: kpi.modelMs ? kpi.tokensOut / (kpi.modelMs / 1000) : 0,
    },
    daily: days,
    heatmap,
    composition: compositionArray(composition),
    tools: [...tools.values()].sort((a, b) => b.count - a.count).slice(0, 40),
    commands: [...commands.values()].sort((a, b) => b.count - a.count).slice(0, 40),
    projects: [...projects.values()].sort((a, b) => b.tokens - a.tokens),
    skills: [...skills.entries()].map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count),
    files: {
      totals: fileTotalsAll,
      top: [...fileAgg.values()]
        .sort((a, b) => b.read + b.written + b.searched - (a.read + a.written + a.searched))
        .slice(0, 40),
    },
    sessions: cards,
    totals: { sessions: summaries.length, inRange: inRange.length, shown: filtered.length },
  };
}

/** One record → the full session dashboard. */
function buildSessionDetail({ record, meta, windows, fallbackWindow, now }) {
  if (!record) return null;
  const summary = sessionSummary(record, meta, windows, fallbackWindow, now);
  const main = mainRequests(record);
  const timeline = [];
  let previous = 0;
  for (const request of record.requests) {
    const prompt = request.input + request.cacheRead;
    const delta = request.agent ? null : prompt - previous;
    if (!request.agent) previous = prompt;
    timeline.push({
      index: request.index,
      at: request.at,
      agent: request.agent,
      modelId: request.modelId,
      input: request.input,
      prompt,
      output: request.output,
      reasoning: request.reasoning,
      cacheRead: request.cacheRead,
      cost: request.cost,
      durationMs: request.durationMs,
      delta,
      error: request.error,
    });
  }
  const events = [];
  for (const compaction of record.compactions) {
    events.push({
      kind: "compaction",
      at: compaction.at,
      tokensBefore: compaction.tokensBefore,
      generation: compaction.generation,
      strategy: compaction.strategy,
    });
  }
  for (const change of record.windows) {
    events.push({ kind: "model", at: change.at, from: change.from, to: change.to });
  }
  for (const error of record.errors) {
    events.push({ kind: "error", at: error.at, code: error.code, message: error.message, agent: error.agent });
  }
  for (const steer of record.steers) {
    events.push({ kind: "steer", at: steer.at });
  }
  for (const agent of record.agents.values()) {
    events.push({ kind: "subagent", at: agent.firstAt, name: agent.name });
  }
  events.sort((a, b) => a.at - b.at);

  // Context events: injections are system messages, compactions come from the log.
  const fromIndex = record.firstKept ? Math.max(0, record.ids.indexOf(record.firstKept)) : 0;
  const counts = compositionCounts(record, fromIndex);
  const lastIndex = lastMainRequest(record)?.index ?? record.sizes.length;
  const previousComposition =
    lastIndex > fromIndex ? compositionArray(scaleComposition(compositionBetween(record, fromIndex, lastIndex), 0)) : [];

  // One chronological strip: model time and tool time, in order.
  const raw = [];
  for (const request of record.requests) {
    if (request.durationMs) raw.push({ at: request.at, kind: "model", ms: request.durationMs });
  }
  for (const command of record.commands) {
    if (command.ms) raw.push({ at: command.at, kind: "tool", ms: command.ms });
  }
  raw.sort((a, b) => a.at - b.at);
  const segments = [];
  for (const segment of raw) {
    const last = segments[segments.length - 1];
    if (last && last.kind === segment.kind) last.ms += segment.ms;
    else segments.push({ ...segment });
    if (segments.length >= 400) break;
  }

  return {
    session: summary,
    timeline,
    events,
    eventCounts: {
      injections: counts.system + counts.injectedContext + counts.skillInjections,
      compactions: record.compactions.length,
      prunes: 0,
    },
    counts,
    previousComposition,
    segments,
    items: contextItems(record, fromIndex),
    turns: turnGroups(record, timeline),
    tools: toolRows(record),
    files: fileRows(record),
    commands: record.commands.slice(-400),
    commandPrograms: commandRows(record),
    agents: agentRows(record),
    skills: [...record.skills.entries()].map(([name, count]) => ({ name, count })),
    compactions: record.compactions,
    windows: record.windows,
    modelSwitches: record.windows.length,
    lastRequest: lastMainRequest(record),
    timing: summary.timing,
    context: {
      tokens: summary.contextTokens,
      window: summary.contextWindow,
      pressure: summary.pressure,
      breakdown: summary.compositionBreakdown,
      scaled: true,
    },
    meta: {
      messages: record.messages,
      schema: record.schema,
      bytes: record.bytes,
      mainRequests: main.length,
    },
  };
}

/** One row per context item, in model read order, for DNA mode. */
function contextItems(record, from = 0) {
  const items = [];
  let step = 0;
  for (let i = from; i < record.sizes.length; i += 1) {
    const sizes = record.sizes[i];
    if (!sizes) continue;
    const role = record.roles?.[i] || "";
    if (role === "assistant") step += 1;
    const toolNames = record.toolNames?.[i] || [];
    const at = record.requests.find((request) => request.index === i)?.at || 0;
    for (const key of CATEGORY_KEYS) {
      const tokens = sizes[key] || 0;
      if (!tokens) continue;
      let label = role || key;
      if (key === "toolCalls") label = toolNames.join(", ") || "tool";
      else if (key === "thinking") label = "thinking";
      else if (key === "assistant") label = "reply";
      else if (key === "system") label = "system";
      else if (key === "skillInjections") label = "skills";
      else if (key === "injectedContext") label = "context";
      else if (key === "toolDefs") label = "tool definitions";
      items.push({ index: i, category: key, label, tokens, at, step, role });
    }
    if (items.length >= 3000) break;
  }
  return items;
}

/** Group timeline steps by turn id, so the timeline can switch to turns. */
function turnGroups(record, timeline) {
  const groups = [];
  let current = null;
  for (const step of timeline) {
    const turnId = record.turnIds?.[step.index] || "";
    const key = turnId || `step-${step.index}`;
    if (!current || current.key !== key) {
      current = {
        key,
        turnId,
        at: step.at,
        steps: 0,
        prompt: 0,
        output: 0,
        cacheRead: 0,
        cost: 0,
        modelMs: 0,
        firstStep: groups.reduce((acc, group) => acc + group.steps, 0),
      };
      groups.push(current);
    }
    current.steps += 1;
    current.prompt = step.prompt;
    current.output += step.output;
    current.cacheRead += step.cacheRead;
    current.cost += step.cost;
    current.modelMs += step.durationMs;
  }
  return groups;
}

/** Plain-text answer for the agent tool: numbers and names, never message text. */
function formatReport(payload, groupBy, limit) {
  const formatNumber = (value) => {
    const number = Number(value) || 0;
    if (number >= 1e6) return `${(number / 1e6).toFixed(2)}M`;
    if (number >= 1e3) return `${(number / 1e3).toFixed(1)}k`;
    return String(Math.round(number));
  };
  const rows = (list, render) => list.slice(0, limit).map((row, index) => `${index + 1}. ${render(row)}`);
  const lines = [];

  if (payload.session) {
    const session = payload.session;
    lines.push(`Session: ${session.title}`);
    lines.push(`Id: ${session.shortId}  Model: ${session.model || "unknown"}  Turns: ${session.turns}  Steps: ${session.steps}`);
    lines.push(
      `Billed tokens: input ${formatNumber(session.tokens.input)}, output ${formatNumber(session.tokens.output)}, cache read ${formatNumber(
        session.tokens.cacheRead,
      )}, cache hit ${(session.cacheHitRate * 100).toFixed(1)}%`,
    );
    lines.push(`Estimated cost: ${session.cost.toFixed(4)}  Tool calls: ${session.toolCalls}  Failures: ${session.failures}`);
    lines.push(
      `Context: ${formatNumber(session.contextTokens)} of ${formatNumber(session.contextWindow)} (${(session.pressure * 100).toFixed(
        1,
      )}%)  Compactions: ${session.compactions}  Subagents: ${session.agents}`,
    );
    const breakdown = payload.context?.breakdown || [];
    if (breakdown.length) {
      lines.push(
        `Composition (estimated, scaled to the last request): ${breakdown
          .filter((entry) => entry.tokens > 0)
          .map((entry) => `${entry.label.en} ${(entry.share * 100).toFixed(0)}%`)
          .join(", ")}`,
      );
    }
    const timing = payload.timing;
    if (timing) {
      lines.push(
        `Timing: model ${(timing.modelMs / 1000).toFixed(1)}s, tools ${(timing.toolMs / 1000).toFixed(1)}s, other ${(
          timing.otherMs / 1000
        ).toFixed(1)}s, output ${timing.outputSpeed.toFixed(0)} tok/s`,
      );
    }
    const files = payload.files || [];
    if (files.length) {
      lines.push(
        `Files: ${files.length} touched, ${files.reduce((sum, file) => sum + file.read, 0)} reads, ${files.reduce(
          (sum, file) => sum + file.written,
          0,
        )} writes, +${files.reduce((sum, file) => sum + file.added, 0)}/-${files.reduce((sum, file) => sum + file.removed, 0)} lines`,
      );
    }
  } else {
    const kpi = payload.kpi;
    lines.push(`Range: ${payload.range.key}`);
    lines.push(
      `Sessions: ${kpi.sessions} (archived ${kpi.archived})  Turns: ${kpi.turns}  Steps: ${kpi.steps}  Tool calls: ${kpi.toolCalls}  Failures: ${kpi.failures}`,
    );
    lines.push(
      `Billed tokens: input ${formatNumber(kpi.tokensIn)}, output ${formatNumber(kpi.tokensOut)}, total ${formatNumber(
        kpi.totalTokens,
      )}, cache hit ${(kpi.cacheHitRate * 100).toFixed(1)}%`,
    );
    lines.push(`Estimated cost: ${Number(kpi.cost).toFixed(4)}  Output speed: ${Number(kpi.outputSpeed).toFixed(0)} tok/s`);
    const breakdown = payload.composition || [];
    if (breakdown.length) {
      lines.push(
        `Composition (estimated): ${breakdown
          .filter((entry) => entry.tokens > 0)
          .map((entry) => `${entry.label.en} ${(entry.share * 100).toFixed(0)}%`)
          .join(", ")}`,
      );
    }
  }

  if (groupBy === "session" && Array.isArray(payload.sessions)) {
    const list = rows(
      payload.sessions,
      (row) =>
        `${row.shortId} ${row.title} — ${formatNumber(row.tokens.total)} tokens, ctx ${(row.pressure * 100).toFixed(0)}%, ${row.toolCalls} tools`,
    );
    if (list.length) lines.push("", "Sessions:", ...list);
  } else if (groupBy === "tool" && Array.isArray(payload.tools)) {
    const list = rows(
      payload.tools,
      (row) => `${row.name} — ${row.count} calls, ${row.errors} errors, ${formatNumber(row.resultTokens)} result tokens`,
    );
    if (list.length) lines.push("", "Tools:", ...list);
  } else if (groupBy === "command" && Array.isArray(payload.commands)) {
    const list = rows(payload.commands, (row) => `${row.program} — ${row.count} runs${row.errors ? `, ${row.errors} errors` : ""}`);
    if (list.length) lines.push("", "Commands:", ...list);
  } else if (groupBy === "file" && Array.isArray(payload.files)) {
    const list = rows(
      payload.files,
      (row) => `${row.path} — read ${row.read}, written ${row.written}, +${row.added}/-${row.removed}`,
    );
    if (list.length) lines.push("", "Files:", ...list);
  } else if (groupBy === "agent" && Array.isArray(payload.agents)) {
    const list = rows(payload.agents, (row) => `${row.name} — ${row.requests} requests, ${formatNumber(row.input + row.output)} tokens`);
    if (list.length) lines.push("", "Subagents:", ...list);
  } else if (groupBy === "project" && Array.isArray(payload.projects)) {
    const list = rows(payload.projects, (row) => `${row.name} — ${row.sessions} sessions, ${formatNumber(row.tokens)} tokens`);
    if (list.length) lines.push("", "Projects:", ...list);
  } else if (groupBy === "skill" && Array.isArray(payload.skills)) {
    const list = rows(payload.skills, (row) => `${row.name} — ${row.count} loads`);
    if (list.length) lines.push("", "Skills:", ...list);
  }

  return lines.join("\n");
}

module.exports = {
  CATEGORY_KEYS,
  buildInsights,
  buildSessionDetail,
  sessionSummary,
  formatReport,
  resolveRange,
  currentComposition,
  scaleComposition,
  compositionArray,
  dayKey,
  timingOf,
  // Exported for the offline self-test.
  __internals: { totalsInRange, cacheHitRate, agentRows, toolRows, fileRows, commandRows, estimateTokens },
};
