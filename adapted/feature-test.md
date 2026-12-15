---
status: CUSTOM
description: Live acceptance-testing methodology for /autofeature:test. Derives its own test plan by reviewing what was built (Test Manifest + code + running surface — a plan is NOT given), then DRIVES the real app like a user — web in a browser (Chrome MCP), or a mobile app in a simulator/emulator (`xcrun simctl` / adb + computer-use) — establishing a session WITHOUT typing a password (browser-session.md's rung ladder), walking each flow, and reporting per-flow PASS/FAIL/BLOCKED with screenshots + console/network errors. Complements agents/test-runner.md (which runs HEADLESS unit/integration/e2e suites); this drives the LIVE app. Advisory — hands failures off to /autofeature, never auto-fixes.
---

# Feature Test — Live Acceptance Driver

Open the real running app, log in, and **use it like a user would** — then report what works and
what's broken. The skill **builds its own test plan by reviewing what was built** (no plan is handed
to it), drives the live surface across web / iOS / Android, and produces a per-flow report.

```
resolve target & scope → derive the test plan (review what was done) → drive the live app → report → offer fixes
```

**This is not the headless suite.** `agents/test-runner.md` runs `npm test` / Playwright / xcodebuild
and summarizes logs — keep using it for that (autofeature Step 8). **This** command exercises a
*deployed/running* product through its real UI and network, the way manual QA does. The two are
complementary; this one never runs the unit suite.

**This is not a product audit.** `/autofeature:product-review` reasons about gaps from the code.
**This** actually clicks the buttons.

---

## Step 1: Resolve target & scope

Parse from the command arguments (all optional — ask only when genuinely ambiguous):

| Intent | Args (any form) | Default if absent |
|--------|-----------------|-------------------|
| **Platform** | `web` / `ios` / `android` | Auto-detect from the repo stack (see below); ask if more than one applies and scope spans both |
| **Target** | `url: https://…` (web); `app:`/`scheme:`/`build:` or a local build (mobile) | Web: a detectable local dev server (`vite`/`next`/`expo` port); Mobile: build from the current repo |
| **Scope** | `whole`/`product`; `branch` (what changed on this branch); named flows/features; `manifest: <path>` | If a manifest exists for this feature/branch → offer it; else ask: whole-product vs branch-diff vs named |
| **Credentials** | `creds: user/pass`, `login: …` | A gitignored `.autofeature/test-credentials.local`, else env vars, else ask (see safety below) |

**Stack auto-detect (platform):**
```bash
# web signal
grep -Eq '"(react|vite|next|react-dom)"' package.json 2>/dev/null && echo WEB
# mobile signals
{ [ -f app.json ] || [ -f app.config.js ] || [ -d ios ] || [ -d android ]; } && echo MOBILE
ls ios/*.xcworkspace ios/*.xcodeproj 2>/dev/null && echo IOS
[ -d android ] && echo ANDROID
```
If the feature is reachable on multiple platforms and scope doesn't pin one, ask which to drive (or
offer to drive each in turn).

Echo what you're about to do so the user can correct course:
> Testing **[scope]** on **[platform]** at **[target]**. Building the test plan from what was
> built… (no plan needed from you.)

### Credential safety — non-negotiable

- Accept credentials inline (`creds:`), from a **gitignored** `.autofeature/test-credentials.local`,
  or from env vars. Prefer the local file for repeat runs.
- **Never** echo, log, screenshot, write into the report, or commit a credential. Redact to
  `••••` in every surface, including error messages and the saved report.
- If a `.autofeature/test-credentials.local` is used, confirm it is gitignored:
  ```bash
  git check-ignore .autofeature/test-credentials.local >/dev/null 2>&1 && echo IGNORED || echo NOT_IGNORED
  ```
  If `NOT_IGNORED`: **STOP** and tell the user to add it (offer to append
  `.autofeature/test-credentials.local` and `.autofeature/test-runs/` to `.gitignore`). Do not read a
  non-ignored creds file — it risks committing secrets.
- If no credentials are available and a flow needs auth, mark those flows **BLOCKED (no credentials)**
  rather than guessing.
- **Credentials are for minting a session, never for typing.** `browser-session.md` owns the
  exchange: a fixture credential goes over HTTP (from the shell, or a same-origin `fetch` the page
  makes), never through the browser's input path. Fixture accounts on non-production targets only —
  a real person's password, including the user's own, is rung 5 (they log in themselves) at every
  tier. Session blobs (`.autofeature/sessions.local.json`, `session-state.local.json`,
  `session-profile.json`) carry the same gitignore rule as the creds file above.

---

## Step 2: Build the test plan by reviewing what was done

The plan is **derived, not given.** Produce an ordered list of flows to drive.

### 2a. Manifest as spine (if one exists)
```bash
# newest manifest for this feature/branch, unless `manifest:` named one
ls -t .autofeature/tests/*.md 2>/dev/null | head -5
```
If a Test Manifest exists (see `feature-test-manifest.md`), its **Acceptance flows (AF-N)** are the
spine of the plan, and its **Setup** tells you the credentials/seed/env needed. Honor its **Out of
scope** — do not flag intended gaps as failures.

### 2b. Review what's actually there (always — manifest or not)
Delegate the read-heavy surface mapping to an **`Explore`** subagent so it doesn't fill main-loop
context. Drive the browser/simulator from the **main loop** (the live MCP session lives here) — only
the *reading* is delegated.

```
Agent({
  run_in_background: false,
  description: "Test surface map",
  subagent_type: "Explore",
  model: "sonnet",  // floor — orchestrator/model-tiers.md
  prompt: "Map the user-facing, testable surface of this app for acceptance testing.
  Repo: [pwd]. Scope: [whole product | changes on branch <name> vs <base> | features: <list>].
  Return (paths + one-line role, no large excerpts):
  1. Web routes/pages (router config, page components) reachable for the scope.
  2. API endpoints the scope exercises (method + path + auth requirement).
  3. Mobile screens + nav paths (navigator config) for the scope.
  4. The login/auth flow: where the login screen/route is and the field selectors or labels.
  5. Any seed-data or feature-flag preconditions implied by the code.
  6. For 'branch' scope: the user-visible behavior added/changed (read `git diff --stat <base>...HEAD`).
  Be concise — a structured surface map, under 1200 words."
})
```
For an **arbitrary URL with no repo**, skip Explore and derive the surface live: navigate the app,
read links/DOM, enumerate reachable pages.

### 2c. Synthesize the plan
Combine the manifest spine + surface map into an ordered flow list, each with: `id`, preconditions
(auth/role/seed), steps, expected result, priority (`critical` first). Filter to the requested scope.
If no manifest existed, you have just generated one on-demand — save it to
`.autofeature/test-runs/<ts>/derived-manifest.md` (format per `feature-test-manifest.md`) and offer to
promote it to `.autofeature/tests/` afterward.

**Show the plan first** (a tight list — flow ids + one-line each), then drive. In automated use,
proceed; if the user is present and the list is long, a quick "drive all N, or a subset?" is fine.

---

## Step 3: Drive the live app

Load the driving tools for the chosen platform via ToolSearch (they're deferred), then drive from the
main loop. Capture evidence with discipline (below). Per flow, record a verdict:

- **PASS** — every expected result observed; no new console errors / failed network calls in the flow.
- **FAIL** — an expected result missing/wrong, an error surfaced, a request 4xx/5xx that shouldn't be,
  or a JS exception during the flow.
- **BLOCKED** — couldn't run (no credentials, app won't boot, dependency down). Not a pass or fail.

### Web — Chrome MCP

Load: `ToolSearch({ query: "claude-in-chrome", max_results: 30 })`. Key tools:
`tabs_context_mcp`, `navigate`, `find`, `read_page` / `get_page_text`, `form_input`,
`computer` (click/type/screenshot), `file_upload`, `read_console_messages`, `read_network_requests`,
`tabs_create_mcp`.

1. **Connect:** `tabs_context_mcp` (shows the tabs and whether a browser is connected). If none, ask the user to open Chrome with the Claude
   extension (do **not** fall back to desktop computer-use for a browser — it's read-only there).
2. **Establish a session once — do not type a password.** Chrome refuses password fields, so
   `form_input` into `#password` no longer completes and a login step built on it blocks every
   auth-gated flow behind it. Follow **`browser-session.md`** instead: check its preconditions, run
   its detection, take the highest rung the app supports (seed-and-mint → dev endpoint →
   same-origin fetch → token injection → storage replay → the human's own session), and clear
   **both** verification signals — the API names the user you intended, and the DOM shows a marker
   that cannot render anonymously. Verification failure **stops the run**: report
   `BLOCKED (session not established at rung N)` with the probe response rather than walking flows
   against a session you could not confirm. Keep one flow that opens the real login screen with the
   fixture user and report it `BLOCKED (password field — Chrome guardrail)`, so "login is never
   tested" cannot hide inside a green run.
3. **Walk each flow:** perform the steps (`navigate` / `find` + `computer` click / `form_input` /
   `file_upload`), then assert the expected visible state via `read_page` / `get_page_text` / `find`.
4. **Capture errors continuously:** after each flow, pull `read_console_messages` (JS errors,
   warnings) and `read_network_requests` (any 4xx/5xx, failed requests). A clean-looking UI with a
   500 in the network log is a **FAIL**.
5. **Screenshot** at each flow's key checkpoint and on any failure (`computer` screenshot action).

> Local build with no running server? Start the dev server yourself (see **Starting and stopping
> what a step needs** below) and drive it with Chrome MCP. Where the preview tools are installed
> (`mcp__Claude_Preview__*`, load with `ToolSearch({ query: "Claude_Preview", max_results: 30 })`)
> they can start and drive the app instead, and the DevTools connector (`mcp__chrome-devtools__*`:
> `new_page`, `navigate_page`, `take_snapshot`, `take_screenshot`, `click`, `fill`,
> `list_console_messages`, `list_network_requests`) can drive it when the Chrome extension is not
> connected. Whatever you use to start a server, it is a process you must account for in **Step 4.5**.

### Starting and stopping what a step needs

Every Bash call is a fresh shell. A variable set in one call (a process id, a port, a folder) is
gone in the next, and only the working directory carries over. So anything a later step must stop
is recorded **in a file**, and every step reads what it needs from the file. Follow
`orchestrator/run-limits.md` sections 1 and 2.

Keep the records in `.autofeature/run-state/` (kept out of git by the one-line exclude step in
run-limits section 1; create it with `mkdir -p`). One file per
thing: `devserver.pgid`, `metro.pgid`, `emulator.pgid`, `simulator.booted` (holds the device name).
A file exists only for something **this run started**. Something already running has no file, so
teardown leaves it alone.

**Start a server (port check, own process group, log, record):**

```bash
mkdir -p .autofeature/run-state .autofeature/logs
PORT=5173
if curl -sf -m 2 "http://127.0.0.1:$PORT" > /dev/null; then
  echo "REUSE: something already serves :$PORT, not starting another"
else
  setsid <dev command> < /dev/null > .autofeature/logs/devserver.log 2>&1 &
  echo $! > .autofeature/run-state/devserver.pgid   # setsid makes the pid the group id
fi
```

If the port answers and you did not start it, reuse it and write no file. If the port is taken but
does not answer like the app, report it and stop. Never start on top of it.

**Wait until ready (counted, 2 minutes, in its own call, with `timeout: 600000` on that call):**

```bash
for i in $(seq 1 60); do curl -sf -m 2 http://127.0.0.1:5173 > /dev/null && { echo READY; break; }; [ "$i" = 60 ] && echo "NOT READY after 60 checks"; sleep 2; done
```

If `READY` was not printed: take the last 30 lines of `.autofeature/logs/devserver.log`, stop what
this step started (the teardown below), mark the flows **BLOCKED (app would not start)**, and
report. Retry once at most, and only after changing something.

**Stop it (same step, even on FAIL or BLOCKED):**

```bash
[ -f .autofeature/run-state/devserver.pgid ] && { kill -TERM -- "-$(cat .autofeature/run-state/devserver.pgid)" 2>/dev/null; sleep 3; kill -KILL -- "-$(cat .autofeature/run-state/devserver.pgid)" 2>/dev/null; rm -f .autofeature/run-state/devserver.pgid; }
```

If the process id file is lost but a port is known, find the owner with `ss -ltnp "sport = :<port>"`
and stop only that, and only if the log shows this run started it.

On a Mac there is no `setsid` and no `ss`. Start the server as its own Bash call with
`run_in_background: true`, stop it by stopping that background task, and find a port's owner with
`lsof -nP -iTCP:<port> -sTCP:LISTEN`.

### iOS — simulator + computer-use

Lifecycle via `xcrun simctl` (there is also an `ios-simulator` skill, which wraps these commands,
if installed; there is no MCP server of that name); **input** via computer-use on the Simulator window.

1. **Boot + launch the app** (each block is its own Bash call, so state goes in files):
   ```bash
   xcrun simctl list devices available | grep -i iphone        # pick a booted/available device
   # only a device you boot is yours to shut down: record it in a file, not a variable
   mkdir -p .autofeature/run-state
   if xcrun simctl list devices | grep "iPhone 15" | grep -q Booted; then echo "already booted, leave it";
   else xcrun simctl boot "iPhone 15" && echo "iPhone 15" > .autofeature/run-state/simulator.booted; fi
   open -a Simulator
   # wait for boot, deadline 5 minutes (run-limits section 2); pass timeout: 600000 on this Bash call
   for i in $(seq 1 150); do xcrun simctl list devices | grep "iPhone 15" | grep -q Booted && { echo BOOTED; break; }; sleep 2; done
   ```
   Build and install with a limit and a log, run once, never watch mode, with `timeout: 600000` on
   the Bash call (or `run_in_background: true` for a build that may run longer; the build limit is
   20 minutes):
   ```bash
   # Expo:        CI=1 timeout --kill-after=15 20m npx expo run:ios < /dev/null > .autofeature/logs/ios-build.log 2>&1; echo "exit=$?"
   # bare RN:     CI=1 timeout --kill-after=15 20m npx react-native run-ios < /dev/null > .autofeature/logs/ios-build.log 2>&1; echo "exit=$?"
   # native:      CI=1 timeout --kill-after=15 20m xcodebuild -scheme <S> -destination 'platform=iOS Simulator,name=iPhone 15' build < /dev/null > .autofeature/logs/ios-build.log 2>&1; echo "exit=$?"
   #              then: xcrun simctl install booted <built.app> && xcrun simctl launch booted <bundle-id>
   ```
   If the app won't build/launch (or boot misses its deadline) → flows are **BLOCKED (app would not
   launch)**; report the last 30 lines of the log (not the full log) and stop what you started. If
   you started a Metro/Expo bundler for this, use the same pattern as the dev server above (port
   check first, `setsid`, process group in `.autofeature/run-state/metro.pgid`, counted wait for
   its port); it is a process you must account for in **Step 4.5**.
2. **Grant input access:** computer-use needs the Simulator —
   `ToolSearch({ query: "computer-use", max_results: 30 })` then `request_access` for **Simulator**
   (native app → full tier: clicks + typing allowed).
3. **Drive:** `screenshot` → locate the control → `left_click` at its coordinates → `type` for text
   fields → `scroll` for lists. Re-`screenshot` to confirm each expected state. (If `idb` or Maestro
   is installed, you may use them for taps instead — note which you used.)
4. **Logs:** bound the stream so it ends by itself, for example
   `timeout 20 xcrun simctl spawn booted log stream --level=error > .autofeature/logs/ios-flow.log`
   (or read the Metro/Expo log under `.autofeature/logs/` for RN), then extract only the failing
   lines for the flow.

### Android — emulator + computer-use

1. **Boot + install** (separate Bash calls, so state goes in files):
   ```bash
   # an emulator already up is not yours to kill: only write the file when this run starts one
   mkdir -p .autofeature/run-state .autofeature/logs
   if adb devices | grep -q 'device$'; then echo "already running, leave it";
   else emulator -list-avds; setsid emulator -avd <avd> -no-snapshot < /dev/null > .autofeature/logs/emulator.log 2>&1 &
        echo $! > .autofeature/run-state/emulator.pgid; fi
   ```
   Wait for boot with a deadline of 5 minutes, in its own call with `timeout: 600000`, not a bare `adb wait-for-device`:
   ```bash
   for i in $(seq 1 150); do [ "$(adb shell getprop sys.boot_completed 2>/dev/null | tr -d '\r')" = 1 ] && { echo BOOTED; break; }; sleep 2; done
   ```
   Build and install once with a limit and a log (build limit 20 minutes, `timeout: 600000` on the
   Bash call or `run_in_background: true`):
   ```bash
   # Expo:    CI=1 timeout --kill-after=15 20m npx expo run:android < /dev/null > .autofeature/logs/android-build.log 2>&1; echo "exit=$?"
   # bare RN: CI=1 timeout --kill-after=15 20m npx react-native run-android < /dev/null > .autofeature/logs/android-build.log 2>&1; echo "exit=$?"
   # apk:     adb install -r <app>.apk && adb shell am start -n <pkg>/<activity>
   ```
   Won't boot or build/launch → **BLOCKED**; report the last 30 lines of the log. If you started the
   emulator or a Metro/Expo bundler, its process group is in `.autofeature/run-state/` (use the dev
   server pattern for the bundler) and it is a process you must account for in **Step 4.5**.
2. **Drive:** computer-use `request_access` for the emulator window, then `screenshot` →
   `left_click` / `type` / `scroll`. (Or `adb shell input tap x y` / `input text` as an alternative —
   note which you used.)
3. **Logs:** `adb logcat -d *:E` (errors only) around each flow — extract the relevant lines.

### Evidence discipline (protects context)

- Save screenshots to `.autofeature/test-runs/<timestamp>/screenshots/` and reference them by **path**
  in the report. Inline (show) only the few that demonstrate a failure.
- **Never dump full logs.** Extract the specific failing console line / network entry / stack top
  (≤5 lines) per failure. This mirrors `test-runner.md`'s "keep logs out of context" rule.
- Bound any raw output with `tail`/`grep` on a finished log file. Never pipe a slow command through
  them (see `orchestrator/run-limits.md` section 1).

---

## Step 4: Report

Write `.autofeature/test-runs/<timestamp>-report.md` and print the summary. Format:

```markdown
# Test Run — <feature/scope> · <platform> · <date>

**Target:** <url or build>   **Scope:** <whole | branch | flows>   **Manifest:** <path or "derived">
**Result:** N passed · M failed · K blocked

## Flows
| id | flow | verdict | evidence |
|----|------|---------|----------|
| AF-1 | Upload profile photo | ✅ PASS | screenshots/af-1-*.png |
| AF-2 | Reject oversized file | ❌ FAIL | screenshots/af-2-fail.png |
| AF-3 | Unauthorized blocked   | ⛔ BLOCKED (no creds) | — |

## Failures (detail)
### AF-2 — Reject oversized file · severity: high
- **Expected:** inline error naming the size limit; old avatar unchanged.
- **Observed:** 20MB file uploaded successfully; no validation.
- **Evidence:** screenshots/af-2-fail.png; network: `POST /api/users/42/avatar → 200`.
- **Repro:** login → /settings/profile → Change photo → pick 20MB jpg → Confirm.
- **Likely cause (optional):** missing server-side size check in the avatar controller.

## Console / network errors seen
- [flow] [error line — file:line if available]

## Notes
- [flake, env issues, anything BLOCKED and why]
```

Severity: **critical** (core flow broken / data loss / security) · **high** (feature broken, no
workaround) · **medium** (degraded) · **low** (cosmetic). Credentials are `••••` everywhere.

---

## Step 4.5: Tear down what you started

Every Bash call is a fresh shell, so teardown cannot rely on a variable set earlier. It reads the
files in `.autofeature/run-state/` that Step 3 wrote (see **Starting and stopping what a step
needs**). A file there means this run started the thing. No file means it was already running
before this run, and it belongs to the user.

- **Stop only what this run started.** A dev server, bundler, simulator or emulator with no file in
  `.autofeature/run-state/` is the user's own work. Leave it running.
- **Stop everything you did start**, even on FAIL/BLOCKED. Teardown is not conditional on a clean run.
  One call, reading the files:
  ```bash
  for f in devserver metro emulator; do
    [ -f .autofeature/run-state/$f.pgid ] && { g=$(cat .autofeature/run-state/$f.pgid); kill -TERM -- "-$g" 2>/dev/null; sleep 3; kill -KILL -- "-$g" 2>/dev/null; rm -f .autofeature/run-state/$f.pgid; }
  done
  [ -f .autofeature/run-state/simulator.booted ] && { xcrun simctl shutdown "$(cat .autofeature/run-state/simulator.booted)"; rm -f .autofeature/run-state/simulator.booted; }
  ```
  - A preview-tool session you started: call the tool's matching stop if it has one.
  - Then confirm: check the ports you used (`ss -ltn "sport = :<port>"`) no longer answer.
- **When in doubt, don't guess.** If a file is missing but you think you started something, find the
  owner of its port (`ss -ltnp "sport = :<port>"`) and stop that one process only if the log shows
  this run started it. Never a blind `pkill -f node`. If you lost track of what you started, say so
  in the report's Notes rather than killing broadly.

This is the same discipline as the Gradle/Kotlin daemons a build leaves behind: a process spawned to
answer one question should not go on drawing memory after the question is answered.

---

## Step 5: Triage & hand-off (offer, never auto-fix)

This command **reports**; fixing is `/autofeature`'s job (mirrors the product-review hand-off).
After the report:

- If failures exist, offer to spin the top ones into fix runs. Ask with `AskUserQuestion`, not a typed
  menu: a typed menu ends the turn and hands the run to the session's model. Print this first:
  > Found [N] failures. Want me to fix the top ones?

  Then one question with these choices:
  - **Build fixes** — run `/autofeature [skip-product-review] fix the following: …` for the
    critical/high failures (the `[skip-product-review]` marker prevents the pre-build product panel
    from re-running on a fix)
  - **Create Trello cards** — one card per failure (only if Trello MCP is connected)
  - **Leave the report** — no action, the user handles it
- Pass each chosen failure to `/autofeature` with its repro steps + likely cause + evidence path so
  the build has full context.
- Never edit app code from this command.

---

## Escalation / hard stops

Stop and ask (AskUserQuestion) when:
1. **No credentials** and the scope is auth-gated (offer: provide creds / test only public flows / abort).
2. **App/site won't load or build** (offer: fix the launch / point me at a deployed URL / abort).
3. **A destructive action** is on the path (delete account, send money, send email/messages, place an
   order). **Never** perform it on a real/shared environment without explicit confirmation — prefer a
   throwaway/seed account. Treat email/message sends and payments as outward-facing per global rules.
4. **The browser extension / a simulator isn't available** for the chosen platform.

---

## Guardrails

- **Derive the plan; don't expect one.** Reviewing what was built is the first job, every run.
- **Drive in the main loop.** The browser/simulator MCP session is bound here; only delegate *reading*
  (the Explore surface map) to a subagent. Don't try to drive one live session from parallel agents.
- **Evidence or it didn't happen.** A PASS needs an observed expected state; a FAIL needs a screenshot
  or a captured error. No verdicts from assumption.
- **Secrets stay secret.** Redact credentials everywhere; refuse a non-gitignored creds file.
- **Sessions are minted, not typed.** No password ever enters the browser's input path — take the
  highest rung `browser-session.md` supports and verify identity twice before driving. An
  unconfirmed session is BLOCKED, never a walked flow.
- **Report, don't fix.** Hand failures to `/autofeature`.
- **Right tool per surface.** Web → Chrome MCP (or the preview tools / DevTools connector where installed); native sim/emulator
  → computer-use for input + simctl/adb for lifecycle. Don't pixel-hunt a web app, don't expect Chrome
  MCP to drive a simulator.

---

## File Reference

| File | Purpose |
|------|---------|
| `adapted/browser-session.md` | **How to get an authenticated browser without typing a password** — preconditions, detection, rungs 0–5, two-signal verification, multi-role, hygiene |
| `adapted/feature-test-manifest.md` | The Test Manifest format — the plan spine when present; how to derive one on-demand |
| `agents/test-runner.md` | The complementary **headless** suite runner (unit/integration/e2e) — not driven here |

| Want instead… | Use |
|---------------|-----|
| Run the unit/integration/e2e suite | (autofeature Step 8 / `agents/test-runner.md`) |
| Find product gaps from the code (no driving) | `/autofeature:product-review` |
| Build a fix for a failure | `/autofeature [skip-product-review] fix: <failure>` |
