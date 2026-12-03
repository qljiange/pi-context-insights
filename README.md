# Context Insights

PI-Desktop port of [dsh-context](https://github.com/bowenliang123/dsh-context) for DeepSeek Harness: a local panel that shows **what the agent is carrying, how it got there, and how it uses it**.

The context is the product here. Every number comes from records PI-Desktop already writes on this machine. Nothing is uploaded, nothing is estimated silently, and nothing is written back.

![panel](renderer/index.html)

---

## What it does

**Insights page** (density matched to dsh-context)

- Six KPI cards for the chosen range: sessions (with archived count), tokens (with turns and steps), estimated cost (with priced sessions), cache hit rate (with cache reads), tool calls (with tool time), active time (with model calls).
- Range control: today / 7 days / 30 days / all, plus a custom from-to date picker; the header shows the exact window.
- 7-day (or 30-day) chart with a token axis, input and output bars, per-day cost tooltips and a cost legend.
- Eight-week activity heatmap with weekday and month labels, a less-to-more legend and a **Tokens / Sessions** switch.
- **Token statistics**: eight categories with share and estimated tokens — system prompt, tool definitions, user messages, injected context, skill injections, tool calls, reasoning, replies.
- **Timing**: model time, tool time and other overhead as a ring, with output speed in tokens per second.
- Four rankings: projects, skills, tool calls and command executions.
- Session list with search over title, project and last message, project chips, an archived toggle, three sort orders, a context-pressure ring and the last-message snippet. Click a row to open its context.

**Session page**

- Header: title, project, model, last update, last-message snippet.
- Ten stats: turns, steps, tool calls, failures, input, output, cost, model time, tool time, compactions, context pressure.
- Current context: stacked bar and a clickable breakdown over the same eight categories, against the model's real context window.
- Preview drawer: the largest item of one category, truncated, only while the setting allows it.
- Timeline: one bar per model request or per turn (step/turn switch, real turn ids from the app database), in **Total** or **Delta** mode, with compaction and model-switch flags and a click-through step detail.
- **DNA mode**: the live context flattened into one row per item in model read order — position, category, tool name, introduced step and token cost — with click-through to that exact message.
- Events: compactions, model switches, errors and subagent spawns.
- File activity: every file read, written or searched, with line deltas for `Write` and `Edit`, filter chips, a path search and a ten-row fold with **Show more**.
- Command executions: per-program grouping, status, wall-clock time and the same ten-row fold.
- Tools table and subagent roster; the tools table folds to ten rows too.

**Agent tool**

`context_report` answers with the same aggregation the panel draws: `scope: active | session | all`, plus `groupBy: tool | file | command | agent | session | project | skill`. It returns numbers and names, never message text.

**Commands**

- `Context Insights: Open insights page`
- `Context Insights: Open this session's context` — opens the panel and reports the live context pressure in a toast.
- `Context Insights: Open sidebar view` — reveals the same dashboard as a sidebar view in the work panel.

---
## Sidebar view

The dashboard also runs as a sidebar view in the work panel. Run `Context Insights: Open sidebar view`, or pick **Context Insights** in the work panel view menu. The view renders `renderer/view.html`, which reuses `panel.css` and `panel.js` and only drops the titlebar band the panel needs. The view declares the `ui.view` permission.

---

## Install

1. Open **Plugins** in PI-Desktop.
2. **Install from file** and pick `local.context-insights-1.4.1.piplug` (produced by `PluginPack`).
3. Reload the plugin if the permission list changed.
4. Open the panel from the command palette: `Context Insights`.

The panel needs no project open: it reads PI-Desktop's own records, not the workspace.

---

## What it is not

- It is not a tokenizer. Composition is **estimated** from character density and then scaled to the prompt size the provider reported for the last request. Totals, costs and cache hits are measured values, not estimates.
- It does not compact, prune or rewrite your context. `local.context-guard` and the host's own compaction do that; this plugin only reports what happened.
- It is not a usage dashboard for other tools. It reads PI-Desktop records only, so Claude Code, Codex or OpenCode usage never appears here.
- It does not replace `pi.token-insights`. That plugin covers cross-tool spend; this one covers context composition, per-request evolution and file/command activity.

---

## Data flow and permissions

Declared permissions: `ui.panel`, `agent.tool.register`.
Declared permissions: `ui.panel`, `ui.view`, `agent.tool.register`.
| Source | Path | Mode |
| --- | --- | --- |
| Session transcripts | `<app data>/sessions/*.jsonl` | read-only |
| App database | `<app data>/pi.sqlite` | read-only, opened and closed per read |
| Own settings | plugin settings store | read, and write only when you change a setting |

- The plugin asks for no host control operation. Selecting a session in PI-Desktop stays a manual step; a card opens the panel's own session view instead.
- No network access. No credentials. No writes outside the plugin's own data directory. Two pieces of text leave the plugin process: a 180-character last-message snippet per session, and a truncated preview of the largest item in one category, the second only while **Show short content previews** is on.
- Two passive caches keep the panel fast: a per-file parse cache keyed by modification time and size, and a database snapshot keyed by its own stamp. Both live in memory.

---

## Settings

| Setting | Default | Meaning |
| --- | --- | --- |
| `defaultRange` | `7d` | Range the insights page opens with |
| `showPreview` | `true` | Off keeps every number and sends no text to the panel |
| `previewChars` | `600` | Length of one preview block (200–2000) |
| `contextWindowFallback` | `131072` | Window assumed when the model record has none |

---

## Reading the numbers

- **Billed tokens** are the sum of what the provider reported for each model request, main and subagent together. The host reports uncached input and cache reads separately, so the prompt size of a request is `input + cacheRead`; the panel shows both.
- **Cost** comes from the usage records the host writes. When a provider has no price list, the cost stays 0 instead of being invented.
- **Context pressure** is the prompt size of the last main-agent request divided by the model's context window from the database.
- **Composition** starts after the last compaction boundary, so the shares describe the window rather than the whole transcript. The system prompt is measured from the harness's own system message payload, and only the last copy counts because the harness re-emits it each turn.
- A session with no transcript yet shows an explicit "session not found" instead of an empty page.

---

## Development

```
PluginScaffold → edit → PluginCheck → PluginPack → install .piplug
```

The panel is plain HTML/CSS/JS; the plugin process is plain CommonJS with two local modules, `lib/host.js` (records) and `lib/aggregate.js` (payloads). Both run outside PI-Desktop for testing with a small Node script that points `HostStore` at a data directory.

---

## License and credit

MIT. The idea, the page structure and the vocabulary come from `dsh-context` by bowenliang123 (Apache-2.0), which deserves the credit for showing how useful a context panel can be. This implementation shares no code with it: it reads PI-Desktop's own transcript and database format.
