/*
 * Context Insights panel.
 *
 * The panel draws; the plugin process measures. Every number here arrived from
 * one of the six `ctx.*` channels, and the panel never reads a file itself.
 */

(() => {
  const bridge = window.pluginBridge;
  const $ = (id) => document.getElementById(id);

  const CATEGORY_COLORS = {
    system: "var(--c-system)",
    toolDefs: "var(--c-tools)",
    user: "var(--c-user)",
    injectedContext: "var(--c-thinking)",
    skillInjections: "var(--c-assistant)",
    toolCalls: "var(--c-results)",
    thinking: "var(--c-attach)",
    assistant: "var(--accent)",
  };

  const I18N = {
    en: {
      appTitle: "Context Insights",
      settings: "Settings",
      tabInsights: "Insights",
      tabSession: "Session",
      today: "Today",
      range7d: "7D",
      range30d: "30D",
      rangeAll: "All",
      apply: "Apply",
      last7: "Last 7 days",
      activity: "Activity",
      byTokens: "Tokens",
      bySessions: "Sessions",
      less: "Less",
      more: "More",
      tokenStats: "Token statistics",
      timingStats: "Timing",
      estimated: "estimated",
      projects: "Projects",
      skills: "Skills",
      toolCalls: "Tool calls",
      commands: "Commands",
      unitProjects: "projects",
      unitSkills: "skills",
      unitTools: "tools",
      unitCommands: "commands",
      unitLoads: "loads",
      unitCalls: "calls",
      unitRuns: "runs",
      unitTokens: "tokens",
      sessions: "Sessions",
      showArchived: "Archived",
      sortRecent: "Recent",
      sortTokens: "Tokens",
      sortContext: "Context",
      searchPlaceholder: "Search title, project or last message",
      kpiSessions: "Sessions",
      kpiArchived: "archived",
      kpiTokens: "Tokens",
      kpiTurns: "turns",
      kpiCost: "Est. cost",
      kpiPriced: "priced",
      kpiCache: "Cache hit",
      kpiTools: "Tool calls",
      kpiToolTime: "tool time",
      kpiActive: "Active time",
      kpiModelCalls: "model calls",
      kpiSteps: "steps",
      pickSession: "Session",
      filterSessions: "Filter sessions",
      context: "Current context",
      ofWindow: "of window",
      compacted: "compacted",
      timeline: "Timeline",
      total: "Total",
      delta: "Delta",
      step: "Step",
      mainAgent: "main",
      subAgent: "sub",
      events: "Events",
      fileActivity: "File activity",
      commandsCard: "Command executions",
      toolsCard: "Tools",
      agentsCard: "Subagents",
      noEvents: "No compaction, model switch or error in this session.",
      noFiles: "No file activity recorded.",
      noCommands: "No shell execution recorded.",
      noAgents: "This session spawned no subagent.",
      loading: "Reading local records…",
      empty: "Nothing in this range.",
      preview: "Preview",
      previewHint: "Truncated preview of the largest item in this category.",
      previewOff: "Content previews are off in the plugin settings.",
      tokens: "tokens",
      requests: "requests",
      turns: "turns",
      steps: "steps",
      failures: "failures",
      cacheRead: "cache read",
      inTok: "Input",
      outTok: "Output",
      cost: "Cost",
      costNote: "Cost covers priced models only",
      toolErr: "errors",
      read: "Read",
      written: "Written",
      searched: "Searched",
      all: "All",
      result: "result tokens",
      avg: "avg",
      time: "Time",
      status: "status",
      program: "program",
      runs: "runs",
      noBridge: "This panel needs the PI-Desktop plugin bridge.",
      cache: "cache",
      window: "window",
      session: "session",
      project: "Project",
      model: "Model",
      updated: "Updated",
      compactEvents: "Compactions",
      modelSwitches: "Model switches",
      modelWait: "Model time",
      thinking: "Reasoning",
      toolArgs: "Tool arguments",
      toolExec: "Tool time",
      otherOverhead: "Other overhead",
      outputSpeed: "Output speed",
      lastMessage: "Last message",
      statsTitle: "Context statistics",
      contextEvents: "Context events",
      injections: "Injections",
      prunes: "Prunes",
      inputOutput: "Input / output",
      userMsgs: "User",
      items: "items",
      browser: "Context browser",
      current: "Current",
      previous: "Previous",
      estimatedTotal: "Estimated total",
      actual: "Actual",
      usedPercent: "of window used",
      totalUsage: "total",
      turn: "Turn",
      dnaMode: "DNA mode",
      newestFirst: "newest first",
      unitStep: "Step",
      unitTurn: "Turn",
      showMore: "Show more",
      showLess: "Show less",
      archived: "Archived",
      settingsHint: "These settings live in the Plugins page under Context Insights.",
      settingDefaultRange: "Default range",
      settingShowPreview: "Content previews",
      settingPreviewChars: "Preview length",
      settingWindow: "Fallback context window",
      on: "on",
      off: "off",
      scanNote: "transcripts",
    },
    zh: {
      appTitle: "上下文洞察",
      settings: "插件设置",
      tabInsights: "总览",
      tabSession: "会话",
      today: "今天",
      range7d: "近 7 天",
      range30d: "近 30 天",
      rangeAll: "全部",
      apply: "应用",
      last7: "最近 7 天用量",
      activity: "活跃度",
      byTokens: "Token",
      bySessions: "会话",
      less: "少",
      more: "多",
      tokenStats: "Token 统计",
      timingStats: "耗时统计",
      estimated: "估算",
      projects: "项目分布",
      skills: "技能加载",
      toolCalls: "工具调用",
      commands: "命令执行",
      unitProjects: "个项目",
      unitSkills: "个技能",
      unitTools: "种工具",
      unitCommands: "条命令",
      unitLoads: "次加载",
      unitCalls: "次调用",
      unitRuns: "次执行",
      unitTokens: "Token",
      sessions: "会话",
      showArchived: "显示已归档",
      sortRecent: "最近更新",
      sortTokens: "Token 总用量",
      sortContext: "当前上下文",
      searchPlaceholder: "搜索标题 / 目录 / 最后消息…",
      kpiSessions: "全部会话",
      kpiArchived: "其中已归档",
      kpiTokens: "Token 消耗",
      kpiTurns: "轮次",
      kpiCost: "预估费用",
      kpiPriced: "已计价",
      kpiCache: "缓存命中",
      kpiTools: "工具调用",
      kpiToolTime: "工具执行",
      kpiActive: "活跃时长",
      kpiModelCalls: "模型调用",
      kpiSteps: "步",
      pickSession: "会话",
      filterSessions: "筛选会话",
      context: "当前上下文",
      ofWindow: "窗口上限",
      compacted: "已压缩",
      timeline: "时间线",
      total: "累计",
      delta: "变化",
      step: "步骤",
      mainAgent: "主 Agent",
      subAgent: "子 Agent",
      events: "事件",
      fileActivity: "文件活动",
      commandsCard: "命令执行",
      toolsCard: "工具",
      agentsCard: "子智能体",
      noEvents: "本会话没有压缩、模型切换或错误。",
      noFiles: "没有文件活动记录。",
      noCommands: "统计范围内暂无命令执行 — 执行命令后，这里会按程序列出次数与最近执行。",
      noAgents: "本会话没有派生子智能体。",
      loading: "正在读取本地记录…",
      empty: "此范围内没有数据。",
      preview: "预览",
      previewHint: "该类中占用最大条目的截断预览。",
      previewOff: "插件设置已关闭内容预览。",
      tokens: "Token",
      requests: "请求",
      turns: "轮次",
      steps: "步",
      failures: "失败",
      cacheRead: "缓存读取",
      inTok: "输入",
      outTok: "输出",
      cost: "费用",
      costNote: "费用（仅含支持计价的模型）",
      toolErr: "错误",
      read: "读取",
      written: "写入",
      searched: "搜索",
      all: "全部",
      result: "结果 Token",
      avg: "平均",
      time: "耗时",
      status: "状态",
      program: "程序",
      runs: "次",
      noBridge: "此面板需要 PI-Desktop 插件桥。",
      cache: "缓存",
      window: "窗口",
      session: "会话",
      project: "项目",
      model: "模型",
      updated: "更新于",
      compactEvents: "压缩",
      modelSwitches: "模型切换",
      modelWait: "模型等待",
      thinking: "模型思考",
      toolArgs: "工具参数",
      toolExec: "工具执行",
      otherOverhead: "其他开销",
      outputSpeed: "输出速度",
      lastMessage: "最后消息",
      statsTitle: "上下文统计",
      contextEvents: "上下文事件",
      injections: "注入",
      prunes: "剪枝",
      inputOutput: "输入输出",
      userMsgs: "用户",
      items: "项",
      browser: "上下文浏览器",
      current: "当前",
      previous: "上一步",
      estimatedTotal: "估算合计",
      actual: "实际",
      usedPercent: "上文已用",
      totalUsage: "总用量",
      turn: "轮",
      dnaMode: "DNA 模式",
      newestFirst: "最新在上",
      unitStep: "步骤",
      unitTurn: "轮次",
      showMore: "展开更多",
      showLess: "收起",
      archived: "已归档",
      settingsHint: "这些设置位于插件页的 Context Insights 设置卡片。",
      settingDefaultRange: "默认时间范围",
      settingShowPreview: "内容预览",
      settingPreviewChars: "预览长度",
      settingWindow: "回退上下文窗口",
      on: "开",
      off: "关",
      scanNote: "转录",
    },
  };

  const CATEGORY_LABELS = {
    en: {
      system: "System prompt",
      toolDefs: "Tool definitions",
      user: "User messages",
      injectedContext: "Injected context",
      skillInjections: "Skill injections",
      toolCalls: "Tool calls",
      thinking: "Reasoning",
      assistant: "Replies",
    },
    zh: {
      system: "系统提示词",
      toolDefs: "工具定义",
      user: "用户消息",
      injectedContext: "注入内容",
      skillInjections: "技能注入",
      toolCalls: "工具调用",
      thinking: "模型思考",
      assistant: "模型回复",
    },
  };

  const state = {
    locale: "en",
    view: "insights",
    range: "7d",
    from: null,
    to: null,
    query: "",
    sort: "recent",
    project: "all",
    showArchived: true,
    heatMode: "tokens",
    meta: null,
    insights: null,
    sessions: null,
    detail: null,
    sessionId: "",
    timelineMode: "total",
    timelineUnit: "step",
    dnaMode: false,
    browserMode: "current",
    selectedStep: null,
    fileFilter: "all",
    fileQuery: "",
    expanded: {},
    busy: false,
    lastRefresh: 0,
  };

  const t = (key) => (I18N[state.locale] || I18N.en)[key] || I18N.en[key] || key;
  const catLabel = (key) => (CATEGORY_LABELS[state.locale] || CATEGORY_LABELS.en)[key] || key;

  /* ---------------------------------------------------------------- helpers */

  const esc = (value) =>
    String(value ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");

  function fmtTok(value) {
    const number = Number(value) || 0;
    if (Math.abs(number) >= 1e6) return `${(number / 1e6).toFixed(2)}M`;
    if (Math.abs(number) >= 1e3) return `${(number / 1e3).toFixed(1)}k`;
    return String(Math.round(number));
  }

  function fmtCost(value) {
    const number = Number(value) || 0;
    if (!number) return "—";
    if (number < 1) return number.toFixed(4);
    return number.toFixed(2);
  }

  function fmtPct(value, digits = 1) {
    return `${((Number(value) || 0) * 100).toFixed(digits)}%`;
  }

  function fmtDuration(ms) {
    const value = Number(ms) || 0;
    if (value < 1000) return `${Math.round(value)} ms`;
    if (value < 60000) return `${(value / 1000).toFixed(1)} s`;
    const minutes = Math.floor(value / 60000);
    const seconds = Math.round((value % 60000) / 1000);
    if (minutes < 60) return `${minutes}m ${seconds}s`;
    const hours = Math.floor(minutes / 60);
    return `${hours}h${minutes % 60}m`;
  }

  function fmtWhen(ts) {
    if (!ts) return "—";
    const date = new Date(ts);
    const locale = state.locale === "zh" ? "zh-CN" : "en-US";
    return date.toLocaleString(locale, { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" });
  }

  function fmtDate(ts) {
    if (!ts) return "—";
    const date = new Date(ts);
    const locale = state.locale === "zh" ? "zh-CN" : "en-US";
    return date.toLocaleDateString(locale, { year: "numeric", month: "2-digit", day: "2-digit" });
  }

  function fmtClock(ts) {
    if (!ts) return "—";
    return new Date(ts).toLocaleTimeString(state.locale === "zh" ? "zh-CN" : "en-US", {
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    });
  }

  function fmtAgo(ts) {
    if (!ts) return "—";
    const diff = Date.now() - ts;
    const minute = 60000;
    const hour = 3600000;
    const day = 86400000;
    if (diff < minute) return "now";
    if (diff < hour) return `${Math.round(diff / minute)}m`;
    if (diff < day) return `${Math.round(diff / hour)}h`;
    return `${Math.round(diff / day)}d`;
  }

  function showToast(message) {
    const node = $("toast");
    node.textContent = message;
    node.classList.remove("hidden");
    clearTimeout(showToast.timer);
    showToast.timer = setTimeout(() => node.classList.add("hidden"), 2600);
  }

  function errorBox(message) {
    return `<div class="error-box">${esc(message)}</div>`;
  }

  function emptyBox(message) {
    return `<div class="empty">${esc(message)}</div>`;
  }

  async function invoke(channel, payload) {
    if (!bridge?.invoke) throw new Error(t("noBridge"));
    const result = await bridge.invoke(channel, payload);
    if (!result) throw new Error(`${channel}: empty reply`);
    if (result.ok === false) throw new Error(result.message || result.code || `${channel} failed`);
    return result;
  }

  /* ------------------------------------------------------------- appearance */

  function applyAppearance(appearance) {
    const base = appearance?.base;
    document.documentElement.dataset.base =
      base === "light" || base === "dark"
        ? base
        : window.matchMedia("(prefers-color-scheme: light)").matches
          ? "light"
          : "dark";
    const locale = String(appearance?.locale || "");
    state.locale = locale.toLowerCase().startsWith("zh") ? "zh" : "en";
    document.documentElement.lang = state.locale === "zh" ? "zh-CN" : "en";
    applyStaticLabels();
  }

  function applyStaticLabels() {
    $("appTitle").textContent = t("appTitle");
    $("settingsLabel").textContent = t("settings");
    document.title = t("appTitle");
    document.querySelectorAll(".tab").forEach((tab) => {
      tab.textContent = tab.dataset.view === "insights" ? t("tabInsights") : t("tabSession");
    });
    const ranges = { today: t("today"), "7d": t("range7d"), "30d": t("range30d"), all: t("rangeAll") };
    document.querySelectorAll("#rangeGroup button").forEach((button) => {
      button.textContent = ranges[button.dataset.range] || button.dataset.range;
    });
    $("rangeApply").textContent = t("apply");
    $("sessionSearch").placeholder = t("searchPlaceholder");
    $("pickerSearch").placeholder = t("filterSessions");
    document.querySelectorAll("[data-i18n]").forEach((node) => {
      const key = node.dataset.i18n;
      if (key && I18N[state.locale]?.[key]) node.textContent = t(key);
    });
    document.querySelectorAll("#sessionSort button").forEach((button) => {
      const map = { recent: "sortRecent", tokens: "sortTokens", context: "sortContext" };
      button.textContent = t(map[button.dataset.sort]);
    });
    document.querySelectorAll("#heatMode button").forEach((button) => {
      button.textContent = button.dataset.mode === "tokens" ? t("byTokens") : t("bySessions");
    });
  }

  /* -------------------------------------------------------------- rendering */

  function kpiCard(label, value, meta) {
    return `<div class="kpi">
      <span class="label">${esc(label)}</span>
      <span class="value">${esc(value)}</span>
      <span class="meta">${esc(meta || "")}</span>
    </div>`;
  }

  function renderKpis() {
    const data = state.insights;
    if (!data) return;
    const kpi = data.kpi;
    $("kpis").innerHTML = [
      kpiCard(t("kpiSessions"), String(kpi.sessions), `${t("kpiArchived")} ${kpi.archived}`),
      kpiCard(t("kpiTokens"), fmtTok(kpi.totalTokens), `${t("kpiTurns")} ${kpi.turns} · ${t("kpiSteps")} ${kpi.steps}`),
      kpiCard(t("kpiCost"), fmtCost(kpi.cost), `${t("kpiPriced")} ${kpi.pricedSessions}/${kpi.sessions}`),
      kpiCard(t("kpiCache"), fmtPct(kpi.cacheHitRate, 2), `${fmtTok(kpi.cacheRead)} ${t("cacheRead").toLowerCase()}`),
      kpiCard(t("kpiTools"), fmtTok(kpi.toolCalls), `${t("kpiToolTime")} ${fmtDuration(kpi.toolMs)}`),
      kpiCard(t("kpiActive"), fmtDuration(data.timing.wallMs), `${t("kpiModelCalls")} ${kpi.modelCalls}`),
    ].join("");
  }

  function renderDaily() {
    const days = state.insights?.daily || [];
    const node = $("dailyChart");
    const height = 132;
    const pad = { top: 12, right: 8, bottom: 24, left: 46 };
    // Draw at the real pixel width so bars and labels keep their size in a narrow view.
    const width = Math.max(260, Math.round(node.clientWidth || 520));
    const max = Math.max(1, ...days.map((day) => day.tokensIn + day.tokensOut));
    const slot = (width - pad.left - pad.right) / Math.max(1, days.length);
    const barWidth = Math.max(3, Math.min(26, slot * 0.3));
    const usable = height - pad.top - pad.bottom;
    const labelStep = Math.max(1, Math.ceil(34 / slot));
    const ticks = [0, 0.25, 0.5, 0.75, 1]
      .map((ratio) => {
        const y = pad.top + ratio * usable;
        return `<line x1="${pad.left}" x2="${width - pad.right}" y1="${y.toFixed(1)}" y2="${y.toFixed(
          1,
        )}" stroke="var(--border)" stroke-dasharray="2 4"></line>
        <text class="axis" x="${pad.left - 6}" y="${(y + 3).toFixed(1)}" text-anchor="end">${fmtTok(max * (1 - ratio))}</text>`;
      })
      .join("");
    const bars = days
      .map((day, index) => {
        const x = pad.left + index * slot + slot / 2;
        const inHeight = (day.tokensIn / max) * usable;
        const outHeight = (day.tokensOut / max) * usable;
        const base = height - pad.bottom;
        const label =
          index % labelStep === 0
            ? `<text class="axis" x="${x.toFixed(1)}" y="${height - 8}" text-anchor="middle">${esc(day.day.slice(5))}</text>`
            : "";
        return `<g>
          <rect class="bar-in" x="${(x - barWidth - 1).toFixed(2)}" y="${(base - inHeight).toFixed(2)}" width="${barWidth.toFixed(
            2,
          )}" height="${inHeight.toFixed(2)}" rx="2"><title>${esc(day.day)} · ${fmtTok(day.tokensIn)} ${esc(
            t("inTok"),
          )} · ${fmtCost(day.cost)}</title></rect>
          <rect class="bar-out" x="${(x + 1).toFixed(2)}" y="${(base - outHeight).toFixed(2)}" width="${barWidth.toFixed(
            2,
          )}" height="${outHeight.toFixed(2)}" rx="2"><title>${esc(day.day)} · ${fmtTok(day.tokensOut)} ${esc(t("outTok"))}</title></rect>
          ${label}
        </g>`;
      })
      .join("");
    node.innerHTML = `<svg viewBox="0 0 ${width} ${height}" role="img">${ticks}${bars}</svg>`;
    const sum = days.reduce((acc, day) => acc + day.cost, 0);
    $("dailySub").textContent = `${fmtCost(sum)} ${t("estimated").toLowerCase()}`;
    $("dailyTitle").textContent = t("last7");
  }

  function renderHeatmap() {
    const cells = state.insights?.heatmap || [];
    const mode = state.heatMode;
    const value = (cell) => (mode === "tokens" ? cell.tokens : cell.sessions);
    const max = Math.max(1, ...cells.map(value));
    $("heatmap").innerHTML = cells
      .map((cell) => {
        const ratio = value(cell) / max;
        const level = value(cell) ? Math.max(1, Math.min(4, Math.ceil(ratio * 4))) : 0;
        return `<span data-level="${level}" title="${esc(cell.day)} · ${fmtTok(cell.tokens)} ${esc(t("tokens"))} · ${cell.sessions} ${esc(
          t("sessions"),
        )}"></span>`;
      })
      .join("");
    const weekdays = state.locale === "zh" ? ["一", "二", "三", "四", "五", "六", "日"] : ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
    $("heatWeekdays").innerHTML = weekdays.map((day) => `<span>${esc(day)}</span>`).join("");
    const months = [];
    let lastMonth = "";
    cells.forEach((cell, index) => {
      const month = cell.day.slice(0, 7);
      if (month !== lastMonth) {
        months.push({ label: month.slice(5), column: Math.floor(index / 7) });
        lastMonth = month;
      }
    });
    $("heatMonths").innerHTML = months
      .map((month) => `<span style="grid-column:${month.column + 1}">${esc(month.label)}</span>`)
      .join("");
    const total = cells.reduce((acc, cell) => acc + cell.tokens, 0);
    const activeDays = cells.filter((cell) => cell.tokens > 0).length;
    $("heatPill").textContent = `${activeDays}/56 · ${fmtTok(total)} ${t("tokens")}`;
  }

  function donutSvg(entries) {
    const total = entries.reduce((acc, entry) => acc + entry.value, 0);
    const radius = 40;
    const circumference = 2 * Math.PI * radius;
    let offset = 0;
    const rings = entries
      .filter((entry) => entry.value > 0)
      .map((entry) => {
        const length = total ? (entry.value / total) * circumference : 0;
        const circle = `<circle cx="52" cy="52" r="${radius}" fill="none" stroke="${entry.color}" stroke-width="12"
          stroke-dasharray="${length.toFixed(2)} ${(circumference - length).toFixed(2)}"
          stroke-dashoffset="${(-offset).toFixed(2)}" transform="rotate(-90 52 52)"><title>${esc(entry.label)}: ${esc(
            entry.display,
          )}</title></circle>`;
        offset += length;
        return circle;
      })
      .join("");
    return `<svg viewBox="0 0 104 104" role="img">
      <circle cx="52" cy="52" r="${radius}" fill="none" stroke="var(--surface-2)" stroke-width="12"></circle>
      ${rings}
      <text class="center" x="52" y="50" text-anchor="middle">${esc(entries.totalLabel || "")}</text>
      <text class="center-label" x="52" y="62" text-anchor="middle">${esc(entries.totalCaption || "")}</text>
    </svg>`;
  }

  function donutRows(entries) {
    return `<div class="donut-legend">${entries
      .filter((entry) => entry.value > 0)
      .map(
        (entry) => `<div class="row"><i style="background:${entry.color}"></i>
          <span>${esc(entry.label)}</span>
          <span class="pct">${esc(entry.share)}</span>
          <span class="val">${esc(entry.display)}</span></div>`,
      )
      .join("")}</div>`;
  }

  function renderComposition() {
    const breakdown = state.insights?.composition || [];
    const total = breakdown.reduce((acc, entry) => acc + entry.tokens, 0);
    const entries = breakdown.map((entry) => ({
      label: catLabel(entry.key),
      value: entry.tokens,
      color: CATEGORY_COLORS[entry.key] || "var(--accent)",
      share: fmtPct(entry.share, 1),
      display: `≈${fmtTok(entry.tokens)}`,
    }));
    entries.totalLabel = fmtTok(total);
    entries.totalCaption = t("tokens");
    $("compositionDonut").innerHTML = `${donutSvg(entries)}${donutRows(entries)}`;
  }

  function renderTiming() {
    const timing = state.insights?.timing;
    if (!timing) return;
    const entries = [
      { label: t("modelWait"), value: timing.modelMs, color: "var(--c-system)", display: `${fmtDuration(timing.modelMs)} · ${timing.modelCalls}` },
      { label: t("toolExec"), value: timing.toolMs, color: "var(--c-tools)", display: `${fmtDuration(timing.toolMs)} · ${timing.toolCalls}` },
      { label: t("otherOverhead"), value: timing.otherMs, color: "var(--c-results)", display: fmtDuration(timing.otherMs) },
    ];
    const total = entries.reduce((acc, entry) => acc + entry.value, 0) || 1;
    entries.forEach((entry) => {
      entry.share = fmtPct(entry.value / total, 1);
    });
    entries.totalLabel = fmtDuration(timing.wallMs);
    entries.totalCaption = t("time");
    $("timingDonut").innerHTML = `${donutSvg(entries)}${donutRows(entries)}`;
    $("timingSub").textContent = `${t("outputSpeed")} ${Math.round(timing.outputSpeed)} tok/s`;
  }

  function renderRanks(target, rows, render, emptyText) {
    const node = $(target);
    if (!rows?.length) {
      node.innerHTML = emptyBox(emptyText || t("empty"));
      return;
    }
    const max = Math.max(1, ...rows.map((row) => row.count || 0));
    node.innerHTML = rows
      .slice(0, 12)
      .map(
        (row) => `<div class="rank">
          <span class="name" title="${esc(row.name || row.program)}">${esc(row.name || row.program)}</span>
          <span class="num">${esc(render(row))}</span>
          <span class="track"><span class="fill" style="width:${(((row.count || 0) / max) * 100).toFixed(1)}%"></span></span>
        </div>`,
      )
      .join("");
  }

  function renderInsightRanks() {
    const data = state.insights;
    if (!data) return;
    $("projectsSub").textContent = `${data.projects.length} ${t("unitProjects")} · ${fmtTok(data.kpi.totalTokens)} ${t("unitTokens")}`;
    renderRanks("projectRanks", data.projects.map((row) => ({ ...row, count: row.sessions })), (row) => `${row.sessions}× · ${fmtTok(row.tokens)}`);
    $("skillsSub").textContent = `${data.skills.length} ${t("unitSkills")} · ${data.skills.reduce((acc, row) => acc + row.count, 0)} ${t("unitLoads")}`;
    renderRanks("skillRanks", data.skills, (row) => `×${row.count}`);
    $("toolsSub").textContent = `${data.tools.length} ${t("unitTools")} · ${data.kpi.toolCalls} ${t("unitCalls")}`;
    renderRanks("toolRanks", data.tools, (row) => `×${row.count}${row.errors ? ` · ${row.errors} ${t("toolErr")}` : ""}`);
    $("commandsSub").textContent = `${data.commands.length} ${t("unitCommands")} · ${data.commands.reduce((acc, row) => acc + row.count, 0)} ${t("unitRuns")}`;
    renderRanks("commandRanks", data.commands, (row) => `×${row.count}`, t("noCommands"));
  }

  function ring(pressure) {
    const radius = 17;
    const circumference = 2 * Math.PI * radius;
    const filled = Math.max(0.02, Math.min(1, Number(pressure) || 0)) * circumference;
    return `<svg class="ring" viewBox="0 0 42 42" role="img">
      <circle class="bg" cx="21" cy="21" r="${radius}" fill="none" stroke-width="4"></circle>
      <circle class="fg" cx="21" cy="21" r="${radius}" fill="none" stroke-width="4"
        stroke-dasharray="${filled.toFixed(2)} ${(circumference - filled).toFixed(2)}" transform="rotate(-90 21 21)"></circle>
      <text class="txt" x="21" y="24" text-anchor="middle">${fmtPct(pressure, 1)}</text>
    </svg>`;
  }

  function renderProjectChips() {
    const data = state.insights;
    if (!data) return;
    const names = ["all", ...data.projects.map((row) => row.name)];
    $("projectChips").innerHTML = names
      .map((name) => {
        const count = name === "all" ? data.sessions.length : data.projects.find((row) => row.name === name)?.sessions || 0;
        return `<button class="chip${state.project === name ? " is-active" : ""}" data-project="${esc(name)}">${esc(
          name === "all" ? t("all") : name,
        )} <span class="chip-count">${count}</span></button>`;
      })
      .join("");
  }

  function renderSessionList() {
    const sessions = state.insights?.sessions || [];
    const node = $("sessionCards");
    if (!sessions.length) {
      node.innerHTML = emptyBox(t("empty"));
      return;
    }
    node.innerHTML = sessions
      .map(
        (session) => `<article class="srow" data-session="${esc(session.id)}">
          <div class="srow-main">
            <div class="srow-title" title="${esc(session.title)}">${esc(session.title)}</div>
            <div class="srow-meta">
              ${session.projectName ? `<span class="tag">${esc(session.projectName)}</span>` : ""}
              ${session.archived ? `<span class="tag">${esc(t("archived"))}</span>` : ""}
              <span>${esc(fmtAgo(session.updatedAt))}</span>
              <span>${esc(fmtDate(session.updatedAt))}</span>
              <span class="mono">${esc(session.shortId)}</span>
            </div>
            ${
              session.lastMessage
                ? `<div class="srow-last" title="${esc(session.lastMessage.text)}"><b>${
                    session.lastMessage.role === "user" ? "U" : "A"
                  }</b> ${esc(session.lastMessage.text)}</div>`
                : ""
            }
          </div>
          <div class="srow-ring">${ring(session.pressure)}</div>
          <div class="srow-stats">
            <span>${esc(t("turns"))} <b>${session.turns}</b> · ${esc(t("steps"))} <b>${session.steps}</b></span>
            <span>${esc(t("kpiTokens"))} <b>${fmtTok(session.tokens.total)}</b></span>
            <span>${esc(t("cost"))} <b>${fmtCost(session.cost)}</b></span>
          </div>
        </article>`,
      )
      .join("");
  }

  function renderInsights() {
    renderKpis();
    renderDaily();
    renderHeatmap();
    renderComposition();
    renderTiming();
    renderInsightRanks();
    renderProjectChips();
    renderSessionList();
    const range = state.insights?.range;
    if (range) {
      $("rangeDisplay").textContent = `${fmtDate(range.since)} → ${fmtDate(range.until - 1)}`;
    }
    if (state.view === "session") renderSessionPicker();
  }

  /* ---------------------------------------------------------- session view */

  function renderSessionPicker() {
    const list = state.sessions?.sessions || state.insights?.sessions || [];
    const query = $("pickerSearch").value.trim().toLowerCase();
    const filtered = list.filter((session) =>
      !query
        ? true
        : `${session.title} ${session.projectName || ""} ${session.shortId} ${session.model || ""}`.toLowerCase().includes(query),
    );
    const select = $("sessionSelect");
    select.innerHTML = filtered
      .map(
        (session) =>
          `<option value="${esc(session.id)}"${session.id === state.sessionId ? " selected" : ""}>${esc(
            `${session.shortId} · ${session.title}`.slice(0, 110),
          )}</option>`,
      )
      .join("");
    if (!filtered.length) {
      select.innerHTML = `<option value="">${esc(t("empty"))}</option>`;
    } else if (!state.sessionId) {
      state.sessionId = filtered[0].id;
      select.value = state.sessionId;
      loadSession(state.sessionId).catch((error) => showToast(error.message));
    }
  }

  function statCard(label, value, meta) {
    return `<div class="stat"><div class="label">${esc(label)}</div><div class="value">${esc(value)}</div>${
      meta ? `<div class="meta">${esc(meta)}</div>` : ""
    }</div>`;
  }

  function renderStack(breakdown) {
    const entries = (breakdown || []).filter((entry) => entry.tokens > 0);
    const total = entries.reduce((acc, entry) => acc + entry.tokens, 0) || 1;
    return `<div class="stack">${entries
      .map(
        (entry) =>
          `<span style="width:${((entry.tokens / total) * 100).toFixed(
            2,
          )}%;background:${CATEGORY_COLORS[entry.key] || "var(--accent)"}" title="${esc(catLabel(entry.key))}: ${fmtTok(
            entry.tokens,
          )} (${fmtPct(entry.share, 1)})"></span>`,
      )
      .join("")}</div>`;
  }

  function renderBreakdown(breakdown) {
    return `<div class="breakdown">${(breakdown || [])
      .filter((entry) => entry.tokens > 0)
      .map(
        (entry) => `<button data-preview="${esc(entry.key)}" title="${esc(t("previewHint"))}">
          <i style="background:${CATEGORY_COLORS[entry.key] || "var(--accent)"}"></i>
          <span>${esc(catLabel(entry.key))}</span>
          <span class="tok">${fmtTok(entry.tokens)} · ${fmtPct(entry.share, 1)}</span>
        </button>`,
      )
      .join("")}</div>`;
  }

  function renderTimeline(detail) {
    const unit = state.timelineUnit || "step";
    const points =
      unit === "turn"
        ? (detail.turns || []).map((turn) => ({
            at: turn.at,
            prompt: turn.prompt,
            output: turn.output,
            cacheRead: turn.cacheRead,
            cost: turn.cost,
            durationMs: turn.modelMs,
            delta: null,
            agent: "",
            error: "",
          }))
        : detail.timeline.filter((step) => (state.timelineMode === "total" ? true : step.delta !== null));
    if (!points.length) return emptyBox(t("empty"));
    const width = 960;
    const height = 168;
    const pad = { top: 14, right: 8, bottom: 22, left: 44 };
    const values = points.map((step) => (state.timelineMode === "total" ? step.prompt : step.delta || 0));
    const max = Math.max(1, ...values);
    const min = Math.min(0, ...values);
    const span = max - min || 1;
    const slot = (width - pad.left - pad.right) / Math.max(1, points.length);
    const barWidth = Math.max(1.5, Math.min(18, slot * 0.72));
    const usable = height - pad.top - pad.bottom;
    const zeroY = pad.top + (max / span) * usable;
    const gridLines = [0, 0.5, 1]
      .map((ratio) => {
        const value = max - ratio * span;
        const y = pad.top + ratio * usable;
        return `<line x1="${pad.left}" x2="${width - pad.right}" y1="${y.toFixed(1)}" y2="${y.toFixed(
          1,
        )}" stroke="var(--border)" stroke-dasharray="2 4"></line>
        <text class="axis" x="${pad.left - 6}" y="${(y + 3).toFixed(1)}" text-anchor="end">${fmtTok(value)}</text>`;
      })
      .join("");
    const bars = points
      .map((step, index) => {
        const value = state.timelineMode === "total" ? step.prompt : step.delta || 0;
        const x = pad.left + index * slot + (slot - barWidth) / 2;
        const heightValue = (Math.abs(value) / span) * usable;
        const y = value >= 0 ? zeroY - heightValue : zeroY;
        const color = step.agent ? "var(--c-thinking)" : step.error ? "var(--danger)" : "var(--accent)";
        return `<rect class="bar" data-step="${index}" x="${x.toFixed(2)}" y="${y.toFixed(2)}" width="${barWidth.toFixed(
          2,
        )}" height="${Math.max(1, heightValue).toFixed(2)}" rx="1.5" fill="${color}" opacity="${
          state.selectedStep === index ? 1 : 0.72
        }"><title>${esc(fmtWhen(step.at))} · ${fmtTok(step.prompt)} ${esc(t("tokens"))} · ${esc(
          fmtTok(step.output),
        )} ${esc(t("outTok"))}${step.agent ? ` · ${esc(step.agent)}` : ""}</title></rect>`;
      })
      .join("");
    const flags = detail.events
      .filter((event) => event.kind === "compaction" || event.kind === "model")
      .map((event) => {
        const index = points.findIndex((step) => step.at >= event.at);
        if (index < 0) return "";
        const x = pad.left + index * slot + slot / 2;
        return `<circle class="flag" cx="${x.toFixed(1)}" cy="${(height - pad.bottom + 8).toFixed(1)}" r="2.5"><title>${esc(
          event.kind,
        )} · ${esc(fmtWhen(event.at))}</title></circle>`;
      })
      .join("");
    return `<div class="timeline"><svg viewBox="0 0 ${width} ${height}" preserveAspectRatio="none" role="img">
      ${gridLines}${bars}${flags}
      <line x1="${pad.left}" x2="${width - pad.right}" y1="${zeroY.toFixed(1)}" y2="${zeroY.toFixed(
        1,
      )}" stroke="var(--border-strong)"></line>
    </svg></div>
    <div class="step-detail" id="stepDetail">${esc(
      `${points.length} ${t("requests")} · ${detail.session.mainRequests} ${t("mainAgent")} / ${detail.session.subagentRequests} ${t(
        "subAgent",
      )}`,
    )}</div>`;
  }

  function renderEvents(detail) {
    if (!detail.events.length) return emptyBox(t("noEvents"));
    return detail.events
      .slice(-60)
      .reverse()
      .map((event) => {
        if (event.kind === "compaction") {
          return `<div class="event"><span class="kind">${esc(t("compacted"))}</span><span class="what">#${event.generation} · ${esc(
            event.strategy,
          )} · ${fmtTok(event.tokensBefore)} →</span><span class="when">${esc(fmtWhen(event.at))}</span></div>`;
        }
        if (event.kind === "model") {
          return `<div class="event"><span class="kind">${esc(t("modelSwitches"))}</span><span class="what">${esc(
            event.from,
          )} → ${esc(event.to)}</span><span class="when">${esc(fmtWhen(event.at))}</span></div>`;
        }
        if (event.kind === "error") {
          return `<div class="event"><span class="kind">${esc(t("failures"))}</span><span class="what">${esc(
            event.code,
          )}${event.agent ? ` · ${esc(event.agent)}` : ""}</span><span class="when">${esc(fmtWhen(event.at))}</span></div>`;
        }
        if (event.kind === "steer") {
          return `<div class="event"><span class="kind">steer</span><span class="what">${esc(fmtClock(event.at))}</span><span class="when">${esc(
            fmtWhen(event.at),
          )}</span></div>`;
        }
        return `<div class="event"><span class="kind">${esc(t("agentsCard"))}</span><span class="what">${esc(
          event.name,
        )}</span><span class="when">${esc(fmtWhen(event.at))}</span></div>`;
      })
      .join("");
  }

  function foldButton(key, total, shown) {
    if (total <= shown) return "";
    const expanded = Boolean(state.expanded?.[key]);
    return `<div class="fold-row"><button class="more-btn" data-more="${key}">${
      expanded ? esc(t("showLess")) : `${esc(t("showMore"))} (${total - shown})`
    }</button></div>`;
  }

  function renderFiles(detail) {
    const query = state.fileQuery.trim().toLowerCase();
    const rows = detail.files.filter((file) => {
      if (state.fileFilter === "read" && !file.read) return false;
      if (state.fileFilter === "written" && !file.written) return false;
      if (state.fileFilter === "searched" && !file.searched) return false;
      return !query || file.path.toLowerCase().includes(query);
    });
    const chips = [
      ["all", t("all")],
      ["read", t("read")],
      ["written", t("written")],
      ["searched", t("searched")],
    ]
      .map(
        ([key, label]) =>
          `<button class="chip${state.fileFilter === key ? " is-active" : ""}" data-file-filter="${key}">${esc(label)}</button>`,
      )
      .join("");
    if (!rows.length) {
      return `<div class="chips">${chips}</div>${emptyBox(t("noFiles"))}`;
    }
    const shown = state.expanded?.files ? 120 : 10;
    const body = rows
      .slice(0, shown)
      .map(
        (file) => `<tr>
          <td class="name" title="${esc(file.path)}">${esc(file.path)}</td>
          <td class="num">${file.read || ""}</td>
          <td class="num">${file.written || ""}</td>
          <td class="num">${file.searched || ""}</td>
          <td class="num">${file.added ? `+${file.added}` : ""}${file.removed ? ` −${file.removed}` : ""}</td>
        </tr>`,
      )
      .join("");
    return `<div class="chips">${chips}<input id="fileSearch" type="search" placeholder="${esc(
      t("fileActivity"),
    )}" value="${esc(state.fileQuery)}" /></div>
      <table><thead><tr><th>Path</th><th>${esc(t("read"))}</th><th>${esc(t("written"))}</th><th>${esc(
        t("searched"),
      )}</th><th>Lines</th></tr></thead><tbody>${body}</tbody></table>
      ${foldButton("files", rows.length, shown)}`;
  }

  function renderCommands(detail) {
    if (!detail.commands.length) return emptyBox(t("noCommands"));
    const all = [...detail.commands].reverse();
    const shown = state.expanded?.commands ? 120 : 10;
    const rows = all
      .slice(0, shown)
      .map(
        (command) => `<tr>
          <td class="name">${esc(command.program)}</td>
          <td>${esc(command.status)}</td>
          <td class="num">${esc(fmtDuration(command.ms))}</td>
          <td class="num">${esc(fmtClock(command.at))}</td>
        </tr>`,
      )
      .join("");
    return `<table><thead><tr><th>${esc(t("program"))}</th><th>${esc(t("status"))}</th><th>${esc(
      t("time"),
    )}</th><th>${esc("clock")}</th></tr></thead><tbody>${rows}</tbody></table>
      ${foldButton("commands", Math.min(all.length, 120), shown)}`;
  }

  function renderTools(detail) {
    if (!detail.tools.length) return emptyBox(t("empty"));
    const shown = state.expanded?.tools ? detail.tools.length : 10;
    const rows = detail.tools
      .slice(0, shown)
      .map(
        (tool) => `<tr>
          <td class="name">${esc(tool.name)}</td>
          <td class="num">${tool.count}</td>
          <td class="num">${tool.errors || ""}</td>
          <td class="num">${esc(fmtDuration(tool.avgMs))}</td>
          <td class="num">${esc(fmtTok(tool.resultTokens))}</td>
        </tr>`,
      )
      .join("");
    return `<table><thead><tr><th>Name</th><th>Calls</th><th>${esc(t("toolErr"))}</th><th>${esc(
      t("avg"),
    )}</th><th>${esc(t("result"))}</th></tr></thead><tbody>${rows}</tbody></table>
      ${foldButton("tools", detail.tools.length, shown)}`;
  }

  function renderAgents(detail) {
    if (!detail.agents.length) return emptyBox(t("noAgents"));
    const rows = detail.agents
      .map(
        (agent) => `<tr>
          <td class="name">${esc(agent.name)}</td>
          <td class="num">${agent.requests}</td>
          <td class="num">${esc(fmtTok(agent.input + agent.output))}</td>
          <td class="num">${esc(fmtDuration(agent.durationMs))}</td>
          <td>${esc(agent.status)}</td>
        </tr>`,
      )
      .join("");
    return `<table><thead><tr><th>Agent</th><th>${esc(t("requests"))}</th><th>${esc(t("tokens"))}</th><th>${esc(
      t("avg"),
    )}</th><th>${esc(t("status"))}</th></tr></thead><tbody>${rows}</tbody></table>`;
  }

  function miniChip(label, value) {
    return `<span class="mini-chip">${esc(label)} <b>${esc(value)}</b></span>`;
  }

  function renderContextStats(detail) {
    const session = detail.session;
    const counts = detail.counts || {};
    const tools = (detail.tools || []).slice(0, 3);
    const files = detail.files || [];
    const reads = files.reduce((acc, file) => acc + file.read, 0);
    const writes = files.reduce((acc, file) => acc + file.written, 0);
    const skillLoads = (detail.skills || []).reduce((acc, row) => acc + row.count, 0);
    return `<article class="card">
      <div class="card-head"><h2>${esc(t("statsTitle"))}</h2><span class="sub">${esc(session.shortId)}</span></div>
      <div class="stat-grid stat-grid-4">
        ${statCard(t("turns"), String(session.turns), "")}
        ${statCard(t("steps"), String(session.steps), "")}
        ${statCard(t("skills"), String(skillLoads), "")}
        ${statCard(t("assistant"), String(counts.assistant || 0), "")}
      </div>
      <div class="mini-rows">
        <div class="mini-row"><span class="mini-label">${esc(t("contextEvents"))}</span>
          ${miniChip(t("injections"), detail.eventCounts?.injections ?? 0)}
          ${miniChip(t("compactEvents"), detail.eventCounts?.compactions ?? 0)}
          ${miniChip(t("prunes"), detail.eventCounts?.prunes ?? 0)}
        </div>
        <div class="mini-row"><span class="mini-label">${esc(t("inputOutput"))}</span><span class="mini-count">${session.requests}</span>
          ${miniChip(t("userMsgs"), counts.user || 0)}${miniChip(t("read"), reads)}${miniChip(t("written"), writes)}
        </div>
        <div class="mini-row"><span class="mini-label">${esc(t("toolCalls"))}</span><span class="mini-count">${session.toolCalls}</span>
          ${tools.map((tool) => miniChip(tool.name, tool.count)).join("") || `<span class="empty-inline">${esc(t("empty"))}</span>`}
        </div>
        <div class="mini-row"><span class="mini-label">${esc(t("commandsCard"))}</span><span class="mini-count">${detail.commands.length}</span>
          ${
            detail.commands.length
              ? detail.commandPrograms
                  .slice(0, 3)
                  .map((row) => miniChip(row.program, row.count))
                  .join("")
              : `<span class="empty-inline">${esc(t("noCommands"))}</span>`
          }
        </div>
      </div>
    </article>`;
  }

  function renderTokenStats(detail) {
    const breakdown = detail.context.breakdown || [];
    const total = breakdown.reduce((acc, entry) => acc + entry.tokens, 0);
    const entries = breakdown.map((entry) => ({
      label: catLabel(entry.key),
      value: entry.tokens,
      color: CATEGORY_COLORS[entry.key] || "var(--accent)",
      share: fmtPct(entry.share, 1),
      display: `≈${fmtTok(entry.tokens)}`,
    }));
    entries.totalLabel = fmtTok(total);
    entries.totalCaption = t("totalUsage");
    return `<article class="card">
      <div class="card-head"><h2>${esc(t("tokenStats"))}</h2><span class="sub">${esc(t("kpiCache"))} ${fmtPct(
        detail.session.cacheHitRate,
        2,
      )}</span></div>
      <div class="donut">${donutSvg(entries)}${donutRows(entries)}</div>
    </article>`;
  }

  function renderBrowser(detail) {
    const rows = detail.context.breakdown || [];
    const counts = detail.counts || {};
    const previous = new Map((detail.previousComposition || []).map((entry) => [entry.key, entry.tokens]));
    const estimated = rows.reduce((acc, entry) => acc + entry.tokens, 0);
    const mode = state.browserMode || "current";
    const dna = Boolean(state.dnaMode);
    const items = dna ? [...(detail.items || [])].reverse().slice(0, 400) : [];
    return `<article class="card">
      <div class="card-head"><h2>${esc(t("browser"))}</h2>
        <div class="seg" id="browserMode">
          <button data-browser="current" class="${mode === "current" && !dna ? "is-active" : ""}">${esc(t("current"))}</button>
          <button data-browser="previous" class="${mode === "previous" && !dna ? "is-active" : ""}">${esc(t("previous"))}</button>
        </div>
        <button class="chip${dna ? " is-active" : ""}" id="dnaToggle">${esc(t("dnaMode"))}</button>
        <span class="sub">${esc(t("estimatedTotal"))} ≈${fmtTok(estimated)} · ${esc(t("actual"))} ${fmtTok(
          detail.context.tokens,
        )}</span>
      </div>
      ${
        dna
          ? `<div class="dna-list">${items
              .map(
                (item) => `<button class="dna-row" data-preview="${esc(item.category)}" data-index="${item.index}">
                  <span class="dna-pos">#${item.index + 1}</span>
                  <i style="background:${CATEGORY_COLORS[item.category] || "var(--accent)"}"></i>
                  <span class="dna-label" title="${esc(item.label)}">${esc(item.label)}</span>
                  <span class="dna-step">${esc(t("step"))} ${item.step}</span>
                  <span class="dna-tokens">≈${fmtTok(item.tokens)}</span>
                </button>`,
              )
              .join("")}</div>
          <div class="timing-axis"><span>${esc(t("total"))} ${detail.items?.length || 0} ${esc(t("items"))}</span><span>${esc(
            t("newestFirst"),
          )}</span></div>`
          : `<div class="browser-rows">${rows
              .map((entry) => {
                const before = previous.get(entry.key) || 0;
                const value = mode === "previous" ? before : entry.tokens;
                const delta = entry.tokens - before;
                return `<button class="browser-row" data-preview="${esc(entry.key)}">
                  <i style="background:${CATEGORY_COLORS[entry.key] || "var(--accent)"}"></i>
                  <span class="b-name">${esc(catLabel(entry.key))}</span>
                  <span class="b-count">${counts[entry.key] || 0} ${esc(t("items"))}</span>
                  <span class="b-delta">${mode === "current" && delta ? `${delta > 0 ? "+" : ""}${fmtTok(delta)}` : ""}</span>
                  <span class="b-value">≈${fmtTok(value)}</span>
                  <span class="b-share">${fmtPct(entry.share, 0)}</span>
                </button>`;
              })
              .join("")}</div>`
      }
    </article>`;
  }

  function renderSessionTiming(detail) {
    const timing = detail.timing || {};
    const total = (timing.modelMs || 0) + (timing.toolMs || 0) + (timing.otherMs || 0) || 1;
    const rows = [
      [t("modelWait"), timing.modelMs || 0, `${timing.modelCalls || 0} ${t("kpiModelCalls")}`],
      [t("thinking"), timing.thinkingMs || 0, `${timing.thinkingBlocks || 0} ${t("items")}`],
      [t("assistant"), timing.replyMs || 0, `${timing.replyBlocks || 0} ${t("items")}`],
      [t("toolArgs"), 0, `${timing.toolArgBlocks || 0} ${t("items")}`],
      [t("toolExec"), timing.toolMs || 0, `${timing.toolCalls || 0} ${t("kpiTools")}`],
      [t("otherOverhead"), timing.otherMs || 0, ""],
    ];
    const segments = (detail.segments || []).slice(0, 200);
    const segmentTotal = segments.reduce((acc, segment) => acc + segment.ms, 0) || 1;
    return `<article class="card">
      <div class="card-head"><h2>${esc(t("timingStats"))}</h2><span class="sub">${esc(t("outputSpeed"))} ${Math.round(
        timing.outputSpeed || 0,
      )} tok/s</span></div>
      <div class="timing-rows">${rows
        .map(
          ([label, ms, meta]) => `<div class="timing-row">
            <span class="t-name">${esc(label)}</span>
            <span class="t-share">${ms ? fmtPct(ms / total, 1) : "—"}</span>
            <span class="t-time">${ms ? fmtDuration(ms) : "—"}</span>
            <span class="t-meta">${esc(meta)}</span>
          </div>`,
        )
        .join("")}</div>
      <div class="timing-strip">${segments
        .map(
          (segment) =>
            `<span class="seg-${segment.kind}" style="width:${((segment.ms / segmentTotal) * 100).toFixed(
              3,
            )}%" title="${esc(segment.kind)} · ${fmtDuration(segment.ms)} · ${esc(fmtClock(segment.at))}"></span>`,
        )
        .join("")}</div>
      <div class="timing-axis"><span>0</span><span>${fmtDuration(timing.wallMs || 0)}</span></div>
    </article>`;
  }

  function renderSession() {
    const detail = state.detail;
    const body = $("sessionBody");
    if (!detail) {
      body.innerHTML = `<div class="skeleton"></div>`;
      return;
    }
    const session = detail.session;
    const pressure = session.pressure;
    const meterClass = pressure > 0.85 ? "danger" : pressure > 0.6 ? "warn" : "";
    const last = detail.lastRequest || {};
    body.innerHTML = `
      <article class="card">
        <div class="session-head">
          <h2>${esc(session.title)}</h2>
          <span class="tag">${esc(session.shortId)}</span>
          ${session.projectName ? `<span class="tag">${esc(t("project"))}: ${esc(session.projectName)}</span>` : ""}
          <span class="tag">${esc(session.model || "—")} (${fmtTok(session.contextWindow)})</span>
          <span class="tag">${esc(t("updated"))} ${esc(fmtWhen(session.updatedAt))}</span>
        </div>
        ${
          session.lastMessage
            ? `<div class="srow-last" title="${esc(session.lastMessage.text)}"><b>${
                session.lastMessage.role === "user" ? "U" : "A"
              }</b> ${esc(session.lastMessage.text)}</div>`
            : ""
        }
      </article>
      <div class="session-grid">
        <div class="session-col">
          ${renderContextStats(detail)}
          ${renderTokenStats(detail)}
          ${renderSessionTiming(detail)}
          <article class="card">
            <div class="card-head"><h2>${esc(t("context"))}</h2><span class="sub">${esc(
              `${fmtTok(detail.context.tokens)} / ${fmtTok(detail.context.window)} · ${fmtPct(pressure, 1)} ${t("usedPercent")}`,
            )}</span></div>
            <div class="meter"><div class="fill ${meterClass}" style="width:${Math.min(100, pressure * 100).toFixed(2)}%"></div></div>
            ${renderStack(detail.context.breakdown)}
            ${renderBreakdown(detail.context.breakdown)}
          </article>
          <article class="card">
            <div class="card-head"><h2>${esc(t("timeline"))}</h2>
              <div class="seg" id="timelineUnit">
                <button data-unit="step" class="${state.timelineUnit === "step" ? "is-active" : ""}">${esc(t("unitStep"))}</button>
                <button data-unit="turn" class="${state.timelineUnit === "turn" ? "is-active" : ""}">${esc(t("unitTurn"))}</button>
              </div>
              <div class="seg" id="timelineMode">
                <button data-mode="total" class="${state.timelineMode === "total" ? "is-active" : ""}">${esc(t("total"))}</button>
                <button data-mode="delta" class="${state.timelineMode === "delta" ? "is-active" : ""}">${esc(t("delta"))}</button>
              </div>
            </div>
            ${renderTimeline(detail)}
            <div class="timeline-foot">
              <span>${esc(t("turn"))} ${session.turns} · ${esc(t("step"))} ${detail.timeline.length} (${esc(t("total"))})</span>
              <span>${esc(t("actual"))} ${fmtTok((last.input || 0) + (last.cacheRead || 0))} · ${esc(t("outTok"))} ${fmtTok(
                last.output || 0,
              )} · ${esc(t("cacheRead").toLowerCase())} ${fmtPct(session.cacheHitRate, 2)}</span>
            </div>
          </article>
        </div>
        <div class="session-col">
          ${renderBrowser(detail)}
          <article class="card">
            <div class="card-head"><h2>${esc(t("events"))}</h2><span class="sub">${detail.events.length}</span></div>
            ${renderEvents(detail)}
          </article>
          <article class="card">
            <div class="card-head"><h2>${esc(t("toolsCard"))}</h2><span class="sub">${detail.tools.length}</span></div>
            ${renderTools(detail)}
          </article>
          <article class="card">
            <div class="card-head"><h2>${esc(t("fileActivity"))}</h2><span class="sub">${esc(
              `${detail.files.length} · +${detail.files.reduce((acc, file) => acc + file.added, 0)}/−${detail.files.reduce(
                (acc, file) => acc + file.removed,
                0,
              )}`,
            )}</span></div>
            ${renderFiles(detail)}
          </article>
          <article class="card">
            <div class="card-head"><h2>${esc(t("commandsCard"))}</h2><span class="sub">${detail.commands.length}</span></div>
            ${renderCommands(detail)}
          </article>
          <article class="card">
            <div class="card-head"><h2>${esc(t("agentsCard"))}</h2><span class="sub">${detail.agents.length}</span></div>
            ${renderAgents(detail)}
          </article>
        </div>
      </div>`;

    const stepDetail = $("stepDetail");
    if (state.selectedStep != null && detail.timeline[state.selectedStep]) {
      const step = detail.timeline[state.selectedStep];
      stepDetail.textContent = `${t("step")} ${state.selectedStep + 1}/${detail.timeline.length} · ${fmtWhen(
        step.at,
      )} · ${fmtTok(step.prompt)} ${t("tokens")} (${fmtTok(step.input)} + ${fmtTok(step.cacheRead)} ${t(
        "cacheRead",
      ).toLowerCase()}) · ${fmtTok(step.output)} ${t("outTok")} · ${fmtDuration(step.durationMs)} · ${fmtCost(
        step.cost,
      )}${step.agent ? ` · ${step.agent}` : ""}`;
    }
  }

  /* -------------------------------------------------------------- preview */

  async function openPreview(category, index) {
    const detail = state.detail;
    if (!detail) return;
    $("preview").classList.remove("hidden");
    $("previewTitle").textContent = `${t("preview")} · ${catLabel(category)}${
      Number.isInteger(index) ? ` · #${index + 1}` : ""
    }`;
    $("previewBody").innerHTML = `<div class="note">${esc(t("loading"))}</div>`;
    try {
      const result = await invoke("ctx.preview", {
        sessionId: detail.session.id,
        category,
        ...(Number.isInteger(index) ? { index } : {}),
      });
      const blocks = result.blocks || [];
      if (!blocks.length) {
        $("previewBody").innerHTML = `<div class="note">${esc(t("empty"))}</div>`;
        return;
      }
      $("previewBody").innerHTML = blocks
        .map(
          (block) => `<div>
            <div class="block-head"><span>${esc(block.tool || block.kind)}</span><span>${
              block.truncated ? `${block.chars} chars` : ""
            }</span></div>
            <pre>${esc(block.text)}</pre>
          </div>`,
        )
        .join("");
    } catch (error) {
      $("previewBody").innerHTML = errorBox(error.message);
    }
  }

  function renderSettings() {
    const settings = state.meta?.settings || {};
    const rows = [
      [t("settingDefaultRange"), settings.defaultRange || "7d"],
      [t("settingShowPreview"), settings.showPreview ? t("on") : t("off")],
      [t("settingPreviewChars"), `${settings.previewChars || 600}`],
      [t("settingWindow"), fmtTok(settings.contextWindowFallback || 131072)],
    ];
    $("settingsTitle").textContent = t("settings");
    $("settingsBody").innerHTML = `
      <div class="note">${esc(t("settingsHint"))}</div>
      <table><tbody>${rows
        .map(([label, value]) => `<tr><td class="name">${esc(label)}</td><td class="num">${esc(value)}</td></tr>`)
        .join("")}</tbody></table>
      <div class="note">${esc(state.meta?.sessionsDir || "")}</div>`;
  }

  /* --------------------------------------------------------------- loading */

  async function loadMeta() {
    try {
      state.meta = await invoke("ctx.meta");
    } catch (error) {
      $("kpis").innerHTML = errorBox(error.message);
    }
  }

  async function loadInsights() {
    if (state.busy) return;
    state.busy = true;
    try {
      state.insights = await invoke("ctx.insights", {
        range: state.range,
        from: state.from,
        to: state.to,
        query: state.query,
        sort: state.sort,
        project: state.project,
        showArchived: state.showArchived,
      });
      state.lastRefresh = Date.now();
      renderInsights();
    } catch (error) {
      $("kpis").innerHTML = errorBox(error.message);
    } finally {
      state.busy = false;
    }
  }

  async function loadSessions() {
    try {
      state.sessions = await invoke("ctx.sessions");
      renderSessionPicker();
    } catch (error) {
      $("sessionBody").innerHTML = errorBox(error.message);
    }
  }

  async function loadSession(sessionId) {
    if (!sessionId) return;
    state.sessionId = sessionId;
    state.selectedStep = null;
    state.expanded = {};
    $("sessionBody").innerHTML = `<div class="skeleton"></div>`;
    try {
      state.detail = await invoke("ctx.session", { sessionId });
      renderSession();
    } catch (error) {
      state.detail = null;
      $("sessionBody").innerHTML = errorBox(error.message);
    }
  }

  async function refresh() {
    await loadInsights();
    if (state.view === "session" && state.sessionId) await loadSession(state.sessionId);
  }

  async function openSessionView(sessionId) {
    switchView("session");
    if (!state.sessions) await loadSessions();
    await loadSession(sessionId);
  }

  function switchView(view) {
    state.view = view;
    document.querySelectorAll(".tab").forEach((tab) => {
      const active = tab.dataset.view === view;
      tab.classList.toggle("is-active", active);
      tab.setAttribute("aria-selected", String(active));
    });
    $("view-insights").classList.toggle("hidden", view !== "insights");
    $("view-session").classList.toggle("hidden", view !== "session");
    if (view === "session") {
      if (!state.sessions) loadSessions().catch((error) => showToast(error.message));
      if (!state.detail) loadSession(state.sessionId || $("sessionSelect").value).catch((error) => showToast(error.message));
    }
  }

  /* ---------------------------------------------------------------- events */

  function syncRangeInputs() {
    const range = state.insights?.range;
    if (!range) return;
    $("rangeFrom").value = new Date(range.since).toISOString().slice(0, 10);
    $("rangeTo").value = new Date(range.until - 1).toISOString().slice(0, 10);
  }

  function wire() {
    document.querySelectorAll(".tab").forEach((tab) => {
      tab.addEventListener("click", () => switchView(tab.dataset.view));
    });

    $("rangeGroup").addEventListener("click", (event) => {
      const button = event.target.closest("button[data-range]");
      if (!button) return;
      state.range = button.dataset.range;
      state.from = null;
      state.to = null;
      document.querySelectorAll("#rangeGroup button").forEach((node) => {
        node.classList.toggle("is-active", node === button);
      });
      loadInsights().then(syncRangeInputs);
    });

    $("rangeApply").addEventListener("click", () => {
      const from = Date.parse($("rangeFrom").value);
      const to = Date.parse($("rangeTo").value);
      if (!Number.isFinite(from) || !Number.isFinite(to)) {
        showToast(t("empty"));
        return;
      }
      state.range = "custom";
      state.from = from;
      state.to = to + 24 * 60 * 60 * 1000 - 1;
      document.querySelectorAll("#rangeGroup button").forEach((node) => node.classList.remove("is-active"));
      loadInsights().then(syncRangeInputs);
    });

    $("refreshBtn").addEventListener("click", () => refresh().then(syncRangeInputs));

    let searchTimer = null;
    $("sessionSearch").addEventListener("input", (event) => {
      clearTimeout(searchTimer);
      const value = event.target.value;
      searchTimer = setTimeout(() => {
        state.query = value;
        loadInsights();
      }, 260);
    });

    $("showArchived").addEventListener("change", (event) => {
      state.showArchived = event.target.checked;
      loadInsights();
    });

    $("sessionSort").addEventListener("click", (event) => {
      const button = event.target.closest("button[data-sort]");
      if (!button) return;
      state.sort = button.dataset.sort;
      document.querySelectorAll("#sessionSort button").forEach((node) => {
        node.classList.toggle("is-active", node === button);
      });
      loadInsights();
    });

    $("projectChips").addEventListener("click", (event) => {
      const chip = event.target.closest("button[data-project]");
      if (!chip) return;
      state.project = chip.dataset.project;
      loadInsights();
    });

    $("heatMode").addEventListener("click", (event) => {
      const button = event.target.closest("button[data-mode]");
      if (!button) return;
      state.heatMode = button.dataset.mode;
      document.querySelectorAll("#heatMode button").forEach((node) => {
        node.classList.toggle("is-active", node === button);
      });
      renderHeatmap();
    });

    $("sessionCards").addEventListener("click", (event) => {
      const row = event.target.closest(".srow");
      if (!row) return;
      openSessionView(row.dataset.session).catch((error) => showToast(error.message));
    });

    $("pickerSearch").addEventListener("input", () => renderSessionPicker());

    $("sessionSelect").addEventListener("change", (event) => {
      const value = event.target.value;
      if (value) loadSession(value).catch((error) => showToast(error.message));
    });

    $("sessionBody").addEventListener("click", (event) => {
      const more = event.target.closest("button[data-more]");
      if (more) {
        const key = more.dataset.more;
        state.expanded = { ...state.expanded, [key]: !state.expanded?.[key] };
        renderSession();
        return;
      }
      const dna = event.target.closest("#dnaToggle");
      if (dna) {
        state.dnaMode = !state.dnaMode;
        renderSession();
        return;
      }
      const unit = event.target.closest("#timelineUnit button");
      if (unit) {
        state.timelineUnit = unit.dataset.unit;
        state.selectedStep = null;
        renderSession();
        return;
      }
      const browser = event.target.closest("#browserMode button");
      if (browser) {
        state.browserMode = browser.dataset.browser;
        renderSession();
        return;
      }
      const mode = event.target.closest("#timelineMode button");
      if (mode) {
        state.timelineMode = mode.dataset.mode;
        state.selectedStep = null;
        renderSession();
        return;
      }
      const bar = event.target.closest("rect[data-step]");
      if (bar) {
        state.selectedStep = Number(bar.dataset.step);
        renderSession();
        return;
      }
      const preview = event.target.closest("button[data-preview]");
      if (preview) {
        openPreview(preview.dataset.preview, preview.dataset.index != null ? Number(preview.dataset.index) : undefined);
        return;
      }
      const filter = event.target.closest("button[data-file-filter]");
      if (filter) {
        state.fileFilter = filter.dataset.fileFilter;
        renderSession();
      }
    });

    $("sessionBody").addEventListener("input", (event) => {
      if (event.target.id !== "fileSearch") return;
      state.fileQuery = event.target.value;
      const caret = event.target.selectionStart;
      renderSession();
      const next = $("fileSearch");
      if (next) {
        next.focus();
        next.setSelectionRange(caret, caret);
      }
    });

    $("previewClose").addEventListener("click", () => $("preview").classList.add("hidden"));
    $("settingsBtn").addEventListener("click", () => {
      renderSettings();
      $("settings").classList.remove("hidden");
    });
    $("settingsClose").addEventListener("click", () => $("settings").classList.add("hidden"));

    document.addEventListener("keydown", (event) => {
      if (event.key === "Escape") {
        $("preview").classList.add("hidden");
        $("settings").classList.add("hidden");
        return;
      }
      const typing = /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName || "");
      if (typing) return;
      if (event.key === "r" || event.key === "R") refresh().then(syncRangeInputs);
      if (event.key === "/") {
        event.preventDefault();
        $("sessionSearch").focus();
      }
    });

    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState !== "visible") return;
      if (Date.now() - state.lastRefresh < 15000) return;
      refresh();
    });

    setInterval(() => {
      if (document.visibilityState !== "visible") return;
      refresh();
    }, 30000);
  }

  async function boot() {
    if (!bridge?.invoke) {
      document.body.dataset.booting = "false";
      $("kpis").innerHTML = errorBox(t("noBridge"));
      return;
    }
    bridge.on?.("appearance:changed", applyAppearance);
    try {
      applyAppearance(await bridge.invoke("app.getAppearance"));
    } catch {
      applyAppearance(null);
    }
    wire();
    if (typeof ResizeObserver === "function") {
      let lastWidth = 0;
      // Keep a reference: an unreferenced observer can be collected and stop firing.
      state.dailyObserver = new ResizeObserver((entries) => {
        const next = Math.round(entries[0].contentRect.width);
        if (next === lastWidth) return;
        lastWidth = next;
        if (state.insights) renderDaily();
      });
      state.dailyObserver.observe($("dailyChart"));
    }
    await loadMeta();
    if (state.meta?.settings?.defaultRange) {
      state.range = state.meta.settings.defaultRange;
      document.querySelectorAll("#rangeGroup button").forEach((node) => {
        node.classList.toggle("is-active", node.dataset.range === state.range);
      });
    }
    await loadInsights();
    syncRangeInputs();
    try {
      const reveal = await invoke("ctx.reveal");
      if (reveal.sessionId) state.sessionId = reveal.sessionId;
    } catch {
      /* the active session is optional */
    }
    document.body.dataset.booting = "false";
  }

  boot().catch((error) => {
    document.body.dataset.booting = "false";
    $("kpis").innerHTML = errorBox(error.message);
  });
})();
