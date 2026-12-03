/**
 * Local PI-Desktop records, opened read-only.
 *
 * Two sources, both owned by the host:
 *   sessions/<id>.jsonl   the transcript: messages, tool calls, usage per model
 *                         request, compaction events
 *   pi.sqlite             session titles, projects, turn totals, the model
 *                         catalog (context window) and provider names
 *
 * Nothing here writes. The database is opened read-only and closed right after
 * each read so the host never waits on this plugin. A missing or locked
 * database degrades to transcript-only data instead of failing the panel.
 */

const { existsSync, readdirSync, readFileSync, statSync } = require("node:fs");
const os = require("node:os");
const path = require("node:path");

/** `<data>/plugins/data/<pluginId>` → `<data>`; the host owns that layout. */
function hostRootFromDataPath(dataPath) {
  return path.resolve(String(dataPath || ""), "..", "..", "..");
}

function resolveHostRoots(dataPath) {
  const fromData = hostRootFromDataPath(dataPath);
  const candidates = [];
  if (fromData && existsSync(path.join(fromData, "sessions"))) candidates.push(fromData);
  const home = path.join(os.homedir(), ".pi-desktop");
  if (!candidates.includes(home)) candidates.push(home);
  const root = candidates.find((dir) => existsSync(path.join(dir, "sessions"))) || candidates[0];
  return {
    hostRoot: root,
    sessionsDir: path.join(root, "sessions"),
    dbFile: path.join(root, "pi.sqlite"),
  };
}

function listTranscripts(sessionsDir) {
  let names = [];
  try {
    names = readdirSync(sessionsDir);
  } catch {
    return [];
  }
  return names
    .filter((name) => name.endsWith(".jsonl"))
    .map((name) => {
      const file = path.join(sessionsDir, name);
      let stat = null;
      try {
        stat = statSync(file);
      } catch {
        return null;
      }
      return {
        file,
        id: name.slice(0, -".jsonl".length),
        mtimeMs: stat.mtimeMs,
        bytes: stat.size,
        stamp: `${stat.mtimeMs}:${stat.size}`,
      };
    })
    .filter(Boolean);
}

function openDb(dbFile) {
  if (!existsSync(dbFile)) return null;
  let sqlite;
  try {
    sqlite = require("node:sqlite");
  } catch {
    return null;
  }
  if (!sqlite?.DatabaseSync) return null;
  try {
    return new sqlite.DatabaseSync(dbFile, { readOnly: true });
  } catch {
    return null;
  }
}

function closeQuietly(db) {
  try {
    db?.close();
  } catch {
    /* closing a failed handle is not interesting */
  }
}

function readDb(dbFile) {
  const db = openDb(dbFile);
  if (!db) return null;
  try {
    const sessions = db
      .prepare(
        "SELECT id, title, project_id, provider_id, model_id, created_at, updated_at, title_source, deleted_at " +
          "FROM sessions",
      )
      .all();
    const projects = db.prepare("SELECT id, name, path FROM projects").all();
    const turns = db
      .prepare("SELECT session_id, status, input_tokens, output_tokens, usage_json, started_at, ended_at FROM turns")
      .all();
    const models = db.prepare("SELECT provider_id, model_id, display_name, context_window FROM models").all();
    const providers = db.prepare("SELECT id, name FROM providers").all();
    const messages = db.prepare("SELECT id, turn_id FROM messages").all();
    return {
      sessions: sessions || [],
      projects: projects || [],
      turns: turns || [],
      models: models || [],
      providers: providers || [],
      messages: messages || [],
    };
  } catch {
    return null;
  } finally {
    closeQuietly(db);
  }
}

function parseJson(value) {
  if (!value || typeof value !== "string") return null;
  try {
    return JSON.parse(value);
  } catch {
    return null;
  }
}

/** One stable view over the host's records, rebuilt when a file stamp moves. */
class HostStore {
  constructor(dataPath) {
    this.dataPath = dataPath;
    this.roots = resolveHostRoots(dataPath);
    this.db = null;
    this.dbStamp = "";
    this.cache = new Map();
  }

  /** Database view, re-read only when pi.sqlite changes. */
  database() {
    let stamp = "-";
    try {
      const stat = statSync(this.roots.dbFile);
      stamp = `${stat.mtimeMs}:${stat.size}`;
    } catch {
      stamp = "-";
    }
    if (stamp !== this.dbStamp) {
      this.dbStamp = stamp;
      this.db = readDb(this.roots.dbFile);
    }
    return this.db;
  }

  /** Session metadata by id, from the database when it is reachable. */
  sessionMeta() {
    const db = this.database();
    const map = new Map();
    if (!db) return { sessions: map, windows: new Map() };
    const projects = new Map((db.projects || []).map((row) => [Number(row.id), row]));
    const providers = new Map((db.providers || []).map((row) => [String(row.id), String(row.name || "")]));
    const windows = new Map();
    for (const row of db.models || []) {
      const window = Number(row.context_window) || 0;
      if (!window) continue;
      windows.set(`${row.provider_id}\u0000${row.model_id}`, window);
      if (!windows.has(`\u0000${row.model_id}`)) windows.set(`\u0000${row.model_id}`, window);
    }
    const turnStats = new Map();
    for (const row of db.turns || []) {
      const id = String(row.session_id || "");
      const entry = turnStats.get(id) || {
        turns: 0,
        running: 0,
        errors: 0,
        input: 0,
        output: 0,
        cost: 0,
        cacheRead: 0,
        activeMs: 0,
      };
      entry.turns += 1;
      if (row.status === "running") entry.running += 1;
      if (row.error_code) entry.errors += 1;
      const started = Number(row.started_at) || 0;
      const ended = Number(row.ended_at) || 0;
      if (started && ended > started) entry.activeMs += ended - started;
      entry.input += Number(row.input_tokens) || 0;
      entry.output += Number(row.output_tokens) || 0;
      const usage = parseJson(row.usage_json);
      if (usage) {
        entry.cacheRead += Number(usage.cacheReadTokens) || 0;
        entry.cost += Number(usage?.cost?.total) || 0;
      }
      turnStats.set(id, entry);
    }
    for (const row of db.sessions || []) {
      const id = String(row.id || "");
      const project = projects.get(Number(row.project_id)) || null;
      map.set(id, {
        id,
        title: String(row.title || ""),
        titleSource: String(row.title_source || ""),
        projectId: row.project_id == null ? null : Number(row.project_id),
        projectName: project ? String(project.name || "") : "",
        projectPath: project ? String(project.path || "") : "",
        dbProviderId: String(row.provider_id || ""),
        dbModelId: String(row.model_id || ""),
        createdAt: Number(row.created_at) || 0,
        updatedAt: Number(row.updated_at) || 0,
        archived: Boolean(Number(row.deleted_at) || 0),
        turns: turnStats.get(id) || null,
        providerName: providers.get(String(row.provider_id || "")) || "",
      });
    }
    return { sessions: map, windows };
  }

  /** Transcript records, parsed once per file stamp. */
  transcripts() {
    const seen = new Set();
    const list = [];
    for (const entry of listTranscripts(this.roots.sessionsDir)) {
      seen.add(entry.file);
      const cached = this.cache.get(entry.file);
      if (cached && cached.stamp === entry.stamp) {
        list.push(cached.record);
        continue;
      }
      const record = parseTranscript(entry);
      this.cache.set(entry.file, { stamp: entry.stamp, record });
      list.push(record);
    }
    for (const file of [...this.cache.keys()]) {
      if (!seen.has(file)) this.cache.delete(file);
    }
    this.attachTurns(list);
    return list;
  }

  /**
   * Turn ids live in the database, not the transcript. Attach them by message
   * id so the timeline can group by turn; the map is cached per database stamp.
   */
  attachTurns(records) {
    const db = this.database();
    if (!db) return;
    if (this.turnStamp !== this.dbStamp) {
      this.turnStamp = this.dbStamp;
      this.turnMap = new Map();
      for (const row of db.messages || []) {
        const id = String(row.id || "");
        if (id) this.turnMap.set(id, String(row.turn_id || ""));
      }
    }
    if (!this.turnMap) return;
    for (const record of records) {
      record.turnIds = record.ids.map((id) => this.turnMap.get(id) || "");
    }
  }
}

const SHELL_TOOLS = new Set(["Bash", "PowerShell", "Shell", "run_command", "exec", "Terminal"]);
const READ_TOOLS = new Set(["Read", "read_file"]);
const WRITE_TOOLS = new Set(["Write", "write_file", "create_file"]);
const EDIT_TOOLS = new Set(["Edit", "edit_file", "apply_patch"]);
const SEARCH_TOOLS = new Set(["Grep", "Glob", "grep", "find", "search"]);
const SKILL_TOOLS = new Set(["Skill", "use_skill", "load_skill"]);

/** Characters → tokens without a tokenizer, the same density idea the host uses. */
function estimateTokens(text) {
  if (!text || typeof text !== "string") return 0;
  let wide = 0;
  let narrow = 0;
  for (const char of text) {
    const code = char.codePointAt(0);
    if (
      (code >= 0x2e80 && code <= 0x9fff) ||
      (code >= 0x3000 && code <= 0x30ff) ||
      (code >= 0xac00 && code <= 0xd7af) ||
      (code >= 0xf900 && code <= 0xfaff) ||
      (code >= 0xff00 && code <= 0xff60)
    ) {
      wide += 1;
    } else {
      narrow += 1;
    }
  }
  return Math.round(wide * 0.95 + narrow / 3.8);
}

function resultText(block) {
  const parts = [];
  const content = block?.result?.content;
  if (Array.isArray(content)) {
    for (const item of content) if (typeof item?.text === "string") parts.push(item.text);
  }
  if (typeof block?.result?.text === "string") parts.push(block.result.text);
  if (!parts.length && typeof block?.text === "string") parts.push(block.text);
  return parts.join("\n");
}

/** First program name of a shell command, so executions can be grouped. */
function commandProgram(command) {
  const text = String(command || "").trim();
  if (!text) return "(empty)";
  const statements = text.split(/\r?\n|;|\|/).map((part) => part.trim()).filter(Boolean);
  for (const statement of statements) {
    const cleaned = statement.replace(/^&\s*/, "");
    const word = cleaned.split(/\s+/)[0].replace(/^["']|["']$/g, "");
    if (!word) continue;
    // Assignments, comments and block keywords are not the program.
    if (word.startsWith("$") || word.startsWith("#") || word.includes("=")) continue;
    if (/^(if|else|elseif|for|foreach|while|function|try|catch|do|switch|return|param|begin|end)$/i.test(word)) continue;
    return word.slice(0, 40);
  }
  return "(empty)";
}

function countLines(text) {
  if (!text) return 0;
  return String(text).split(/\r?\n/).length;
}

function editLineDelta(ops) {
  if (typeof ops !== "string") return { added: 0, removed: 0 };
  let added = 0;
  let removed = 0;
  for (const line of ops.split(/\r?\n/)) {
    if (line.startsWith("+")) added += 1;
    const cut = /^CUT\s+(\d+)\.=(\d+)/.exec(line);
    if (cut) removed += Math.max(0, Number(cut[2]) - Number(cut[1]) + 1);
    const put = /^PUT\s+(\d+)\.=(\d+)/.exec(line);
    if (put) removed += Math.max(0, Number(put[2]) - Number(put[1]) + 1);
  }
  return { added, removed };
}

/**
 * The system prompt is not in the message blocks: the host keeps it in
 * `meta.modelSystem.messageJson`. A full snapshot carries named sections
 * (`runtime`, `context`, `skills`, `toolsAdded`), and a later message may carry
 * only an incremental addition. Sections map onto the panel's categories.
 */
function systemSections(item) {
  const out = { system: 0, toolDefs: 0, skillInjections: 0, injectedContext: 0, full: false, toolDefCount: 0 };
  const raw = item?.meta?.modelSystem?.messageJson;
  if (typeof raw !== "string" || !raw) {
    out.system = estimateTokens(item?.blocks?.[0]?.text || "");
    return out;
  }
  try {
    const parsed = JSON.parse(raw);
    const content = typeof parsed?.content === "string" ? parsed.content : "";
    if (content.trim()) out.injectedContext += estimateTokens(content);
    const countTools = (value) => {
      if (!value) return 0;
      if (Array.isArray(value)) return value.length;
      if (typeof value === "object") return Object.keys(value).length;
      return 1;
    };
    const sections = parsed?.sections;
    if (sections && typeof sections === "object") {
      out.full = true;
      for (const [key, value] of Object.entries(sections)) {
        const text = typeof value === "string" ? value : JSON.stringify(value);
        if (typeof text !== "string" || !text.trim()) continue;
        const tokens = estimateTokens(text);
        if (key === "skills") out.skillInjections += tokens;
        else if (key === "context") out.injectedContext += tokens;
        else if (key === "toolsAdded") {
          out.toolDefs += tokens;
          out.toolDefCount += countTools(value);
        } else out.system += tokens;
      }
      return out;
    }
    const added = parsed?.toolsAdded;
    if (added) {
      out.toolDefs += estimateTokens(typeof added === "string" ? added : JSON.stringify(added));
      out.toolDefCount += countTools(added);
    }
  } catch {
    /* a malformed payload still gets measured as raw text */
  }
  if (!out.full) out.system += estimateTokens(raw);
  return out;
}

/**
 * One message → estimated tokens per context category. Text is measured here
 * and dropped; only the numbers reach the cached record.
 */
function messageSizes(item) {
  const sizes = {
    system: 0,
    toolDefs: 0,
    user: 0,
    injectedContext: 0,
    skillInjections: 0,
    toolCalls: 0,
    thinking: 0,
    assistant: 0,
  };
  const role = String(item.role || "");
  for (const block of item.blocks || []) {
    const type = String(block?.type || "");
    if (type === "text") {
      const tokens = estimateTokens(block.text);
      if (role === "assistant") sizes.assistant += tokens;
      else if (role !== "system") sizes.user += tokens;
      continue;
    }
    if (type === "thinking") {
      sizes.thinking += estimateTokens(block.text);
      continue;
    }
    if (type === "attachment") {
      const bytes = Number(block.size) || 0;
      sizes.injectedContext += Math.min(1600, Math.max(60, Math.round(bytes / 490)));
      continue;
    }
    if (type === "tool_call") {
      sizes.toolCalls += estimateTokens(JSON.stringify(block.args ?? {}));
      sizes.toolCalls += estimateTokens(resultText(block));
    }
  }
  return sizes;
}

/** One short snippet of the last real message, for the session card. */
function lastMessageOf(item) {
  const role = String(item.role || "");
  if (role !== "user" && role !== "assistant") return null;
  const parts = [];
  for (const block of item.blocks || []) {
    if (block?.type === "text" && typeof block.text === "string" && block.text.trim()) parts.push(block.text.trim());
  }
  if (!parts.length) return null;
  const text = parts.join(" ").replace(/\s+/g, " ");
  return { role, text: text.slice(0, 180), at: Date.parse(item.createdAt || "") || 0 };
}

/**
 * One transcript → the numbers the panel draws. Message text never survives
 * this function except the single last-message snippet.
 */
function parseTranscript(entry) {
  const record = {
    id: entry.id,
    file: entry.file,
    mtimeMs: entry.mtimeMs,
    bytes: entry.bytes,
    schema: 0,
    createdAt: 0,
    messages: 0,
    ids: [],
    sizes: [],
    roles: [],
    blockCounts: [],
    toolNames: [],
    turnIds: [],
    toolDefCount: 0,
    requests: [],
    compactions: [],
    errors: [],
    steers: [],
    tools: new Map(),
    files: new Map(),
    commands: [],
    agents: new Map(),
    windows: [],
    skills: new Map(),
    attachments: { count: 0, bytes: 0 },
    timing: { modelMs: 0, toolMs: 0, outputTokens: 0, reasoningTokens: 0, blocks: 0, firstAt: 0, lastAt: 0 },
    lastMessage: null,
    firstKept: null,
    parseError: false,
  };
  let text = "";
  try {
    text = readFileSync(entry.file, "utf8");
  } catch {
    record.parseError = true;
    return record;
  }
  let index = -1;
  let lastModel = "";
  const systemCandidates = [];
  for (const line of text.split(/\r?\n/)) {
    if (!line.trim()) continue;
    let item;
    try {
      item = JSON.parse(line);
    } catch {
      continue;
    }
    if (item.type === "session") {
      record.schema = Number(item.schema) || 0;
      record.createdAt = Date.parse(item.createdAt || "") || 0;
      continue;
    }
    if (item.type === "compaction") {
      const before = Number(item.tokensBefore) || 0;
      record.compactions.push({
        at: Date.parse(item.createdAt || "") || 0,
        tokensBefore: before,
        generation: Number(item?.details?.generation) || record.compactions.length + 1,
        strategy: String(item?.details?.strategy || "summary"),
        modelId: String(item.modelId || ""),
      });
      if (item.firstKeptMessageId) record.firstKept = String(item.firstKeptMessageId);
      continue;
    }
    if (item.type !== "message") continue;
    index += 1;
    record.messages += 1;
    record.ids[index] = typeof item.id === "string" ? item.id : "";
    record.sizes[index] = messageSizes(item);
    record.roles[index] = String(item.role || "");
    const blockCounts = { thinking: 0, text: 0, toolCall: 0 };
    const toolNames = [];
    for (const block of item.blocks || []) {
      if (block?.type === "thinking") blockCounts.thinking += 1;
      else if (block?.type === "text") blockCounts.text += 1;
      else if (block?.type === "tool_call") {
        blockCounts.toolCall += 1;
        toolNames.push(String(block.name || "tool"));
      }
    }
    record.blockCounts[index] = blockCounts;
    record.toolNames[index] = toolNames;
    const meta = item.meta || {};
    const agent = meta.agentName ? String(meta.agentName) : "";
    const at = Date.parse(item.createdAt || "") || 0;
    if (at) {
      if (!record.timing.firstAt) record.timing.firstAt = at;
      record.timing.lastAt = at;
    }

    if (item.role === "system") {
      const sections = systemSections(item);
      systemCandidates.push({ index, sections });
    }

    const snippet = lastMessageOf(item);
    if (snippet) record.lastMessage = snippet;

    if (meta.agentName) {
      const group = record.agents.get(agent) || {
        name: agent,
        requests: 0,
        input: 0,
        output: 0,
        reasoning: 0,
        cacheRead: 0,
        cost: 0,
        firstAt: at,
        lastAt: at,
        status: "done",
      };
      group.lastAt = at;
      record.agents.set(agent, group);
    }
    if (meta.steering) record.steers.push({ at, index });
    if (meta.error?.code) {
      record.errors.push({
        at,
        index,
        code: String(meta.error.code).slice(0, 80),
        message: String(meta.error.message || "").slice(0, 200),
        agent,
      });
    }
    for (const block of item.blocks || []) {
      if (block?.type === "attachment") {
        record.attachments.count += 1;
        record.attachments.bytes += Number(block.size) || 0;
      }
    }
    if (item.role === "assistant" && meta.usage) {
      const usage = meta.usage;
      const input = Number(usage.inputTokens) || 0;
      const output = Number(usage.outputTokens) || 0;
      const reasoning = Number(usage.reasoningTokens) || 0;
      const duration = Number(meta.responseDurationMs) || 0;
      const request = {
        index,
        at,
        agent,
        modelId: String(meta.modelId || ""),
        providerId: String(meta.providerId || ""),
        input,
        output,
        reasoning,
        cacheRead: Number(usage.cacheReadTokens) || 0,
        cacheWrite: Number(usage.cacheWriteTokens) || 0,
        cost: Number(usage?.cost?.total) || 0,
        durationMs: duration,
        error: meta.error?.code ? String(meta.error.code).slice(0, 60) : "",
      };
      record.requests.push(request);
      record.timing.modelMs += duration;
      record.timing.outputTokens += output;
      record.timing.reasoningTokens += reasoning;
      if (meta.modelId && meta.modelId !== lastModel) {
        if (lastModel) record.windows.push({ at, index, from: lastModel, to: String(meta.modelId) });
        lastModel = String(meta.modelId);
      }
      if (agent) {
        const group = record.agents.get(agent);
        if (group) {
          group.requests += 1;
          group.input += input;
          group.output += output;
          group.reasoning += reasoning;
          group.cacheRead += request.cacheRead;
          group.cost += request.cost;
          group.status = meta.error?.code ? "error" : "done";
        }
      }
    }
    for (const block of item.blocks || []) {
      if (!block) continue;
      if (block.type === "thinking" || block.type === "text") record.timing.blocks += 1;
      if (block.type !== "tool_call") continue;
      record.timing.blocks += 1;
      const name = String(block.name || "tool");
      const duration = Number(block.durationMs) || 0;
      const failed = block.status === "error" || block?.result?.isError === true;
      const stat = record.tools.get(name) || { name, count: 0, errors: 0, ms: 0, resultTokens: 0 };
      stat.count += 1;
      if (failed) stat.errors += 1;
      stat.ms += duration;
      stat.resultTokens += estimateTokens(resultText(block));
      record.tools.set(name, stat);
      record.timing.toolMs += duration;

      const args = block.args || {};
      if (SKILL_TOOLS.has(name)) {
        const skill = String(args.skill ?? args.name ?? args.id ?? "").trim();
        if (skill) record.skills.set(skill, (record.skills.get(skill) || 0) + 1);
      }
      const target = typeof args.path === "string" ? args.path : typeof args.file_path === "string" ? args.file_path : "";
      if (target && (READ_TOOLS.has(name) || WRITE_TOOLS.has(name) || EDIT_TOOLS.has(name) || SEARCH_TOOLS.has(name))) {
        const file = record.files.get(target) || { path: target, read: 0, written: 0, searched: 0, added: 0, removed: 0 };
        if (READ_TOOLS.has(name)) file.read += 1;
        if (WRITE_TOOLS.has(name)) {
          file.written += 1;
          file.added += countLines(args.content);
        }
        if (EDIT_TOOLS.has(name)) {
          file.written += 1;
          const delta = editLineDelta(args.ops);
          file.added += delta.added;
          file.removed += delta.removed;
        }
        if (SEARCH_TOOLS.has(name)) file.searched += 1;
        record.files.set(target, file);
      } else if (!target && SEARCH_TOOLS.has(name) && typeof args.pattern === "string") {
        const key = `${name}:${args.pattern}`.slice(0, 120);
        const file = record.files.get(key) || { path: key, read: 0, written: 0, searched: 0, added: 0, removed: 0 };
        file.searched += 1;
        record.files.set(key, file);
      }
      if (SHELL_TOOLS.has(name)) {
        record.commands.push({
          at,
          index,
          agent,
          program: commandProgram(args.command ?? args.cmd ?? args.script),
          status: failed ? "error" : String(block.status || "success"),
          ms: duration,
        });
      }
    }
  }
  if (systemCandidates.length) {
    // One full snapshot stays in the window; sectionless messages add to it.
    let snapshot = null;
    const additions = { system: 0, toolDefs: 0, skillInjections: 0, injectedContext: 0 };
    for (const candidate of systemCandidates) {
      if (candidate.sections.full) {
        if (!snapshot || candidate.sections.system + candidate.sections.skillInjections > snapshot.sections.system + snapshot.sections.skillInjections) {
          snapshot = candidate;
        }
      } else {
        additions.system += candidate.sections.system;
        additions.toolDefs += candidate.sections.toolDefs;
        additions.skillInjections += candidate.sections.skillInjections;
        additions.injectedContext += candidate.sections.injectedContext;
      }
    }
    const chosen = snapshot || systemCandidates[systemCandidates.length - 1];
    record.toolDefCount = snapshot ? snapshot.sections.toolDefCount : 0;
    const target = record.sizes[chosen.index];
    if (target) {
      target.system = (snapshot ? snapshot.sections.system : 0) + additions.system;
      target.toolDefs = (snapshot ? snapshot.sections.toolDefs : 0) + additions.toolDefs;
      target.skillInjections = (snapshot ? snapshot.sections.skillInjections : 0) + additions.skillInjections;
      target.injectedContext = (snapshot ? snapshot.sections.injectedContext : 0) + additions.injectedContext;
    }
  }
  record.files = new Map([...record.files].sort((a, b) => b[1].read + b[1].written - (a[1].read + a[1].written)).slice(0, 400));
  return record;
}

module.exports = {
  HostStore,
  resolveHostRoots,
  estimateTokens,
  countLines,
  commandProgram,
  // Exported for the offline self-test.
  __internals: { parseTranscript, editLineDelta, resultText, systemSections, lastMessageOf },
};
