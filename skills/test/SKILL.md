---
name: test
description: |
  Acceptance-test a LIVE running app by driving it like a user, not the headless unit suite. Opens the browser (Chrome MCP) or an iOS simulator / Android emulator, logs in, walks the flows, and reports per-flow PASS/FAIL/BLOCKED with screenshots and console/network errors.
  Use it to check a feature works in the real app. Builds its own plan; advisory only.
model: sonnet
argument-hint: "[url: <url> creds: <user/pass>] [ios|android] [branch|whole|<flows>] [manifest: <path> | <path to an Ardour acceptance.md>]"
allowed-tools:
  - Bash
  - Read
  - Write
  - Edit
  - Grep
  - Glob
  - AskUserQuestion
  - WebFetch
  - Agent
  - Skill
  - TaskCreate
  - TaskUpdate
  - Monitor
  - TaskStop
  - PushNotification
  - mcp__trello__get_card
  - mcp__trello__getCard
  - mcp__trello__add_comment
  - mcp__trello__addComment
---

**Models.** Every agent this command spawns names its model and passes `run_in_background: false`, per `${CLAUDE_PLUGIN_ROOT}/orchestrator/model-tiers.md`. Fable is used only when the user asks for it (`model: fable`, plain words such as "use fable", or `agents-model: fable` in their owner file). If your environment says you are running on a Fable model, say once: "This session is on Fable, so the orchestration follows Fable after this turn. Agents stay on Sonnet and Opus." Then carry on.

# AutoFeature Test — Live Acceptance Driver

Drive the **real running app** and report what works and what's broken. This command **builds its own
test plan by reviewing what was built** (you don't hand it one), then opens the app — web in a
browser, or mobile in a simulator/emulator — logs in, walks each flow, and writes a per-flow report.

It complements, and does **not** replace, the headless suite (`agents/test-runner.md` / autofeature
Step 8). This one clicks the actual buttons.

Time limits, waits and retry caps follow `orchestrator/run-limits.md`; the methodology file applies
them to servers, emulators and builds.

## Plugin files

The plugin's files are in `${CLAUDE_PLUGIN_ROOT}`. That path is filled in when this command loads, so
nothing has to be run to find it. A file read from that folder may still call it `$AUTOFEATURE_HOME`, or
show an unfilled `CLAUDE_PLUGIN_ROOT` placeholder. Both mean the path above. Neither is a shell
variable, so write the path out in any shell command that needs it.

## Where things stand

Collected as this command loaded, for the folder it was started in. If the target repo is a
different folder, or something has changed since, run `af-context build <folder>` again and trust
that instead.

```!
af-context build 2>/dev/null || echo "(af-context did not run. Collect these facts in the first step.)"
```


---

## Settings

Set per user with `/plugin configure autofeature`. A value that still shows as a `${user_config...}`
placeholder has not been set: use the fallback beside it. Refer to these by name in the steps and
never paste a placeholder into a shell command.

| Setting | Value | Fallback when unset |
|---------|-------|---------------------|
| Repos folder | `${user_config.repos_folder}` | the folder that holds the current repo, then `~/dev` |
| Ardour workspace | `${user_config.ardour_workspace}` | ask once, when a request names an Ardour file that can't be found |

**`--steps`.** If the arguments are exactly `--steps`, print this command's step headings, one per
line, and stop. Read nothing else and run nothing.

## Step 1: Resolve target, scope & credentials

The stack, branch, changed files and checkpoints are already under "Where things stand" in the main file. Run the checks yourself only if that block is missing or out of date.

Read `${CLAUDE_PLUGIN_ROOT}/adapted/feature-test.md` and follow **Step 1**. Parse from the arguments
(all optional): platform (`web`/`ios`/`android`, auto-detected from the stack if absent), target
(`url:` / mobile build), scope (`whole` / `branch` / named flows / `manifest:`), and credentials
(`creds:` / a gitignored `.autofeature/test-credentials.local` / env).

**Credential safety is non-negotiable** (per feature-test.md): never echo, log, screenshot, write to
the report, or commit a credential; redact to `••••` everywhere; refuse a non-gitignored creds file.

**Credentials mint a session; they are never typed.** Chrome refuses password fields, so read
`${CLAUDE_PLUGIN_ROOT}/adapted/browser-session.md` and check its three preconditions here — non-production
target, fixture credentials only, no real person's password. A production target or a human's real
credential means rung 5 (the user authenticates in their own browser), not a blocked run.

**An Ardour pack as the plan.** If the arguments name an Ardour handoff pack or its `acceptance.md`
(`manifest:` or a bare path), its checks are the plan's spine in place of a Test Manifest. Read
`${CLAUDE_PLUGIN_ROOT}/orchestrator/ardour-pack.md` sections 1 and 3: one flow per AC number, a
check marked `(Q<n>)` is BLOCKED until that question is answered, one marked `[not by app use]` is
not run, and the report goes by AC number. The pack is read, never written to.

Echo what you're about to test so the user can correct course before driving.

---

## Step 2: Preflight — confirm the driver is available

Confirm the right driving surface is connected for the chosen platform (these MCP tools are deferred —
load them via ToolSearch as feature-test.md Step 3 describes):

- **Web** → Claude-in-Chrome MCP (`mcp__claude-in-chrome__*`): `ToolSearch({ query: "claude-in-chrome", max_results: 30 })`,
  then `tabs_context_mcp`. If no browser is connected, ask the user to open Chrome with the Claude
  extension. (Local build with no server → start the dev server per feature-test.md and drive it the
  same way; the preview tools `mcp__Claude_Preview__*` or the DevTools connector
  `mcp__chrome-devtools__*` are alternatives where installed.) Don't degrade to desktop
  computer-use — it can't reach the page's JS, which is what the session ladder runs on.
- **iOS** → `xcrun simctl` available (there is no `ios-simulator` MCP server) for lifecycle +
  `ToolSearch({ query: "computer-use", max_results: 30 })` → `request_access` for **Simulator** for input.
- **Android** → `adb`/`emulator` on PATH + computer-use access for the emulator window.

If the required driver isn't available for the chosen platform, surface it and offer alternatives
(switch platform / point at a deployed URL / abort) — don't silently degrade to a wrong tool.

---

## Step 3: Derive the plan, drive, and report

Continue following `${CLAUDE_PLUGIN_ROOT}/adapted/feature-test.md`:

- **Step 2 (Build the plan):** review what was built — use the Test Manifest as the spine if one
  exists (`.autofeature/tests/*.md` — format in `feature-test-manifest.md`), and **always** also map
  the live surface (delegate the read-heavy mapping to an `Explore` subagent with `model: "sonnet"`; drive from the main
  loop). Synthesize an ordered flow list filtered to the scope; show it, then drive.
- **Step 2.5 (Session):** for web, establish auth per `adapted/browser-session.md` — highest supported
  rung, then **both** verification signals before any flow runs. An unconfirmed session is
  `BLOCKED (session not established at rung N)` with the probe response, never a walked flow.
- **Step 3 (Drive):** per-platform playbook (Chrome MCP / simulator + computer-use / emulator + adb).
  Capture screenshots + console/network errors with the evidence discipline (save to
  `.autofeature/test-runs/<ts>/`, reference by path, never dump full logs).
- **Step 4 (Report):** write `.autofeature/test-runs/<ts>-report.md` and print the per-flow summary
  (PASS / FAIL / BLOCKED + severity + evidence + repro).

Do **not** redo the methodology here — relay what driving the app produced.

---

## Step 4: Hand off failures (offer — never auto-fix)

Per feature-test.md Step 5: offer to spin the top failures into `/autofeature [skip-product-review]
fix: …` runs (passing repro + evidence) and/or Trello cards. This command reports; building fixes is
`/autofeature`'s job. It never edits app code.

---

## Relationship to other commands

| Command | What it does |
|---------|--------------|
| `/autofeature:test` (this) | **Drives the live app** and reports per-flow PASS/FAIL — derives its own plan |
| `/autofeature` Step 8 / `agents/test-runner.md` | Runs the **headless** unit/integration/e2e suite |
| `/autofeature:ui-test` | **Web-only** browser driver for seeded fixtures — same session ladder, no simulators |
| `/autofeature:product-review` | Finds product gaps **from the code** (no driving) |
| `/autofeature` | Builds & ships a feature — and emits the Test Manifest this command consumes |

Natural flow: `/autofeature` (build → ships + writes the manifest) → `/autofeature:test` (drive it) →
`/autofeature fix:` (close any failures).

## File Reference

| File | Purpose |
|------|---------|
| `adapted/feature-test.md` | The methodology — drivers (web/iOS/Android), plan derivation, credential safety, evidence, report, hand-off |
| `adapted/browser-session.md` | Authenticating the browser **without typing a password** — preconditions, detection, rungs 0–5, two-signal verification |
| `adapted/feature-test-manifest.md` | The Test Manifest format — the plan spine when present; on-demand generation |
