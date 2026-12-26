# AutoFeature — File Manifest

Tracks the status of every file: original gstack extracts vs. adapted/custom files.

---

## Legend

| Status | Meaning |
|--------|---------|
| `ORIGINAL` | Direct extract from gstack. Content is unchanged from source. |
| `ADAPTED` | Based on a gstack source, but modified. See `changes:` frontmatter in the file. |
| `CUSTOM` | New file — no gstack source. Written from scratch. |

---

## Source Files (`source/`)

Original extracts from gstack. **Do not edit these** — they are the reference baseline. To change methodology, edit the corresponding `adapted/` file instead. When gstack releases updates, diff the new gstack version against these files to decide what to pull in.

| File | gstack Source | Status | Notes |
|------|--------------|--------|-------|
| `source/ethos.md` | `gstack/ETHOS.md` | `ORIGINAL` | Full extract. Core builder philosophy. |
| `source/office-hours.md` | `gstack/office-hours/SKILL.md.tmpl` | `ORIGINAL` | Partial — builder mode only. Startup diagnostic omitted. |
| `source/plan-eng-review.md` | `gstack/plan-eng-review/SKILL.md.tmpl` | `ORIGINAL` | Full extract. `{{PLACEHOLDERS}}` kept as markers. |
| `source/review.md` | `gstack/review/SKILL.md.tmpl` | `ORIGINAL` | Full extract. `{{PLACEHOLDERS}}` kept as markers. |
| `source/ship.md` | `gstack/ship/SKILL.md.tmpl` | `ORIGINAL` | Full extract. `{{PLACEHOLDERS}}` kept as markers. |
| `source/autoplan-principles.md` | `gstack/autoplan/SKILL.md.tmpl` | `ORIGINAL` | Partial — 6 decision principles and classification only. |
| `source/investigate.md` | `gstack/investigate/SKILL.md.tmpl` | `ORIGINAL` | Full extract. gstack freeze hook reference preserved. |
| `source/review-checklist.md` | `gstack/review/checklist.md` | `ORIGINAL` | Full extract. Unmodified. |
| `source/review-design-checklist.md` | `gstack/review/design-checklist.md` | `ORIGINAL` | Full extract. Unmodified. |
| `source/review-specialists-security.md` | `gstack/review/specialists/security.md` | `ORIGINAL` | Full extract. Unmodified. |
| `source/review-specialists-testing.md` | `gstack/review/specialists/testing.md` | `ORIGINAL` | Full extract. Unmodified. |

---

## Adapted Files (`adapted/`)

Working files used by the skill. Edit these freely — changes take effect immediately.

| File | Adapted From | Status | Key Changes |
|------|-------------|--------|-------------|
| `adapted/feature-interrogation.md` | `source/office-hours.md` | `ADAPTED` | Builder mode only; no gstack bins; added stack detection; simplified design doc path |
| `adapted/feature-plan.md` | `source/plan-eng-review.md` | `ADAPTED` | No gstack bins; unit tests only; Node/React/RN/Swift/Kotlin checks; **added error mapping, shadow path testing, observability checklist** |
| `adapted/feature-investigate.md` | `source/investigate.md` | `ADAPTED` | No gstack freeze mechanism; added stack-specific patterns and debug commands; kept Iron Law + 5 phases |
| `adapted/feature-review.md` | `source/review.md` | `ADAPTED` | No Greptile; no adversarial step; no gstack bins; references feature-review-checklist.md and feature-design-check.md |
| `adapted/feature-review-checklist.md` | `source/review-checklist.md` + `source/review-specialists-security.md` + `source/review-specialists-testing.md` | `ADAPTED` | Rails/Python refs replaced with Node/React/RN/Swift/Kotlin; specialists merged inline; Fix-First heuristic unchanged |
| `adapted/feature-design-check.md` | `source/review-design-checklist.md` | `ADAPTED` | No gstack-diff-scope; added React Native specific checks; added Swift/SwiftUI checks; added missing UI states category |
| `adapted/feature-devex-check.md` | *(none)* | `CUSTOM` | Developer-experience pass over the diff, run from the pre-ship review. |
| `adapted/feature-ship.md` | `source/ship.md` | `ADAPTED` | No gstack bins; no eval suites; no gstack metrics; detects test command dynamically; simplified CHANGELOG handling |
| `adapted/feature-deploy-verify.md` | *(none)* | `CUSTOM` | Post-ship deploy verification — Netlify branch deploy polling, Railway log health check, E2E smoke against preview URL, PR body update with preview links |
| `adapted/feature-seo-audit.md` | *(none)* | `CUSTOM` | SEO audit methodology — codebase scan (rendering strategy, meta tags, sitemap, robots.txt, structured data, Netlify config, semantic HTML), live site check via WebFetch, findings report with severity scoring and React/Vite/Netlify fix reference |
| `adapted/feature-product-review.md` | *(none)* | `CUSTOM` | CEO/PM/flow-walker product review — method behind `workflow-scripts/product-review.js` (map product surface → 3 lenses in parallel → adversarially verify gap/flow claims against code → synthesize): inputs and returned fields, severity rubric, report format, and report-then-offer-to-fix hand-off. Runs pre-build (Step 4.5) and standalone |
| `adapted/feature-advice.md` | *(none)* | `CUSTOM` | Scoped single-feature review — method behind `workflow-scripts/feature-review.js` (scan only the relevant code → product advisor ∥ build advisor → synthesize one opinionated recommendation). Opinion + build plan for the feature under discussion, NOT a whole-product audit |
| `adapted/market-review.md` | *(none)* | `CUSTOM` | Market & fundability review — method behind `workflow-scripts/market-review.js` (frame → market ∥ gap ∥ VC analysts with cited live web research → adversarial bear-case stress test → citation verify → managing-partner synthesis). Produces an investment memo: usefulness + TAM/SAM/SOM, competitive gap & moat, fundability verdict (stage/check/valuation/milestones), risks, next steps, investor one-pager, sources appendix |
| `adapted/feature-test.md` | *(none)* | `CUSTOM` | Live acceptance-testing methodology — derives its own test plan by reviewing what was built, then DRIVES the running app (web via Chrome MCP; iOS/Android via simulator/emulator + computer-use), logs in with given credentials, walks flows, reports per-flow PASS/FAIL/BLOCKED with screenshots + console/network errors, hands failures to `/autofeature`. Credential-redaction + evidence-discipline rules. Complements `agents/test-runner.md` (headless suites) |
| `adapted/browser-session.md` | *(none)* | `CUSTOM` | **Session establishment for browser-driven testing — how to authenticate WITHOUT typing a password.** Claude in Chrome refuses password fields, so a login step built on `form_input` into `#password` blocks every auth-gated flow behind it; this replaces it. Three refuse-the-run preconditions (non-production target, fixture credentials only, never a real person's password), a detection procedure that reads the repo's storage key / cookie flags / seeder and probes the live login endpoint rather than guessing, and a six-rung ladder: **0** seeder emits sessions · **1** dev-only `/__test/login` endpoint (404-guarded, reuses the app's own `issueSession`) · **2** same-origin `fetch` login so an httpOnly `Set-Cookie` lands in the real jar · **3** token injected at the frontend's actual storage key · **4** storage-state replay · **5** the human's own session (the only rung for real credentials). Two-signal verification gate — the API must name the intended user AND the DOM must show a marker that cannot render anonymously — because a session that silently didn't take makes every flow fail for the same wrong reason and reads as a catastrophically broken product. Multi-role handling, redaction + gitignore rules for session blobs, and a defined return contract for callers. Shared by `ui-test.md`, `test.md` and `award-ui.md` |
| `adapted/feature-test-manifest.md` | *(none)* | `CUSTOM` | Test Manifest format — the re-runnable acceptance spec (header + setup + surfaces built + acceptance flows AF-N + out-of-scope) emitted at autofeature ship **Step 10.5**; the plan spine `/autofeature:test` consumes when present, or generates on-demand. Shared single source of truth for producer (ship) + consumer (test) |
| `adapted/feature-copy-audit.md` | *(none)* | `CUSTOM` | Copy audit methodology — AI-tell catalogue (punctuation tics: staccato full stops, dash pivots, headline colons, semicolons; rhythm: punchline fragments, negation pivots, rule-of-three; marketing-bot vocabulary), stack-aware string discovery (marketing pages, in-app UI, email/SMS templates, meta tags, source-locale i18n), severity = surface visibility × tell density, rewrite rules with read-aloud test, optional per-project voice file (`.autofeature/voice.md`) |
| `adapted/feature-patterns-audit.md` | *(none)* | `CUSTOM` | Pattern census methodology — census-not-lint philosophy, 10-dimension table + canonical-helper hunt, canon selection rules (dominant ≠ canonical; `⚖ PROPOSED` for contested calls; explicit Silent), 🔴/🟡/🟢 severity rubric, `.autofeature/patterns.md` template (≤150 lines: Canonical/Banned/Silent per dimension + helper registry + decisions log), audit/check/establish/fix procedures, ship write-back protocol (additions only) |

---

## Workflow scripts (`workflow-scripts/`)

Shipped Workflow scripts. Commands call them by path (`Workflow({ scriptPath: "${CLAUDE_PLUGIN_ROOT}/workflow-scripts/<name>.js", args: {...} })`) instead of having the model retype a script. Each returns structured fields plus a finished `report` string, and reports anything a bound dropped.

| File | Status | Description |
|------|--------|-------------|
| `workflow-scripts/feature-review.js` | `CUSTOM` | Scan → product advisor (`product-strategist`) ∥ build advisor → synthesize. Used by `feature-review.md`; method in `adapted/feature-advice.md`. |
| `workflow-scripts/market-review.js` | `CUSTOM` | Frame → market ∥ gap ∥ VC analysts → bear case → citation Verify (`maxVerify` clamped to 12) → managing-partner memo. Used by `market-review.md`. |
| `workflow-scripts/product-review.js` | `CUSTOM` | Map → three `product-strategist` lenses → verify up to 8 claims → synthesize. Used by `/autofeature:product-review` and Step 4.5 of the autofeature pipeline. |
| `workflow-scripts/copy-audit.js` | `CUSTOM` | Discover copy → up to 4 bucket auditors → dedupe in code, full audit report. Used by `copy.md`. |
| `workflow-scripts/patterns-census.js` | `CUSTOM` | Surface map → census groups A-D → per-dimension merge in code, full audit report. Used by `patterns.md`. |
| `workflow-scripts/award-verify.js` | `CUSTOM` | Two modes, the same diff. `each`: two blind readers per distinct clause text, one skeptic per distinct dispute. `batched` (default above 40 clause texts): four files of clause texts, two blind readers each, then ONE skeptic with the code open who sorts every disagreement into real fault (severity, who it underpays), customer choice, internal field or reader error. Internal fields (`window_days`, `priority`, `trigger`) are listed apart and go to no skeptic. Limit `maxRows` 3000. Used by `award-verify.md`; method in `awards/verify-workflow.md`. |
| `workflow-scripts/award-clause-audit.js` | `CUSTOM` | One auditor per clause group (group files written by `af-award-clauses`) → one verdict per clause → merged work list. Every auditor is told what the calling app does (`appDoes`). Limit `maxGroups` 80. Used by `award-clause-audit.md`; method in `awards/clause-audit-workflow.md`. |
| `workflow-scripts/award-scenarios.js` | `CUSTOM` | Prices whole employment situations and judges each against the award's words; the adjudicator is given the customer choices. `each`, or `batched` (default above 10 scenarios: three files, two readers each, one adjudicator). Lists first any record whose lines do not make its total. Limit `maxScenarios` 300. Used by `award-scenarios.md`; method in `awards/scenario-workflow.md`. |
| `workflow-scripts/award-map-clauses.js` | `CUSTOM` | Step 4 triage fan-out for `award-map.md`, one opus agent per clause family, each pointed at the nearest mapped award's files; exact repeat shared-code reports dropped. Limit `maxFamilies` 120. |

The folder is deliberately not named `workflows/`. Claude Code registers every script in a plugin folder of that name as a named workflow, and a named workflow takes over the slash command with the same name: `/autofeature:product-review <text>` then starts the script with the text as its args and never loads the command file.

---

## Scripts on the path (`bin/`)

Claude Code puts a plugin's `bin/` on the path of every Bash call, so commands and agents run these by name. Each one replaces a block of shell the model used to retype, and each prints one plain verdict line.

| File | Status | Description |
|------|--------|-------------|
| `bin/af-detect` | `CUSTOM` | What kind of repo this is: stack, package manager, and the run-once test, e2e, build, lint and typecheck commands. `--online` adds the base branch and the pull request. The one source for stack detection. |
| `bin/af-run` | `CUSTOM` | The one way to run a test, build or install: closed input, a log under `.autofeature/logs/`, a hard time limit and a "no output" limit by kind (the repo's `.autofeature/limits.md` replaces them), the whole process tree stopped at a limit, one verdict line. Rules in `orchestrator/run-limits.md`. |
| `bin/af-wait` | `CUSTOM` | The one way to wait: for a port, a URL, a file, a log line, a port to close or a command to succeed, always with a deadline. |
| `skills/ios-ui-test-lessons/` | `CUSTOM` | Reference skill, not a command: 17 lessons for writing and debugging iOS simulator UI tests, moved out of `ritchies-ios-test` so the session that writes the tests can load them. An index in `SKILL.md`, the lessons in four `reference/` files |
| `bin/af-context` | `CUSTOM` | Where things stand, printed as a command loads: `af-detect` output, changed files and the newest checkpoints (`build`), plus the Ritchies repos on this machine (`ritchies`), or the compliance service and its mapping state files (`award`). Only reads, and always exits 0, because a load-time command that fails stops the command loading. |
| `bin/af-signins` | `CUSTOM` | Whether the command-line tools a release needs (`signins:` in the project file) are signed in. Fixed read-only checks, side by side, never shows what a tool prints |
| `bin/af-ritchies-stack` | `CUSTOM` | Starts, checks and stops the local Ritchies stack (in-memory Mongo, API, web) on its fixed ports, reusing anything already running. |
| `bin/af-award-db` | `CUSTOM` | Every award database call. Finds the compliance service, loads `.env`, prints which database it is about to use, and refuses (exit 78) when that is not the one the step asked for. `local`, `prod`, `proxy up|down|status`. |
| `bin/af-award-build` | `CUSTOM` | A fresh local database holding an award's rule files as they are now: copies a base that has the award's text and none of its rules, migrates, loads with `--initial`, and points `af-award-db local` at the copy. `--set-base` makes the base (from the committed seed when the award already has rules). Drops nothing. |
| `bin/af-award-compare` | `CUSTOM` | What the other mapped awards have that this one does not: keyed rows, clauses in the same words with a rule there and none here, clauses that differ by a few words, customer choices, and files that name the others. Each is built or settled with a reason; exit 3 while any is open. |
| `bin/af-award-failures` | `CUSTOM` | Two vitest JSON reports compared by test name: new failures and tests that no longer run fail the gate (a reason file explains a renamed test); fixed means passed now, not merely absent. |
| `bin/af-award-verify-rows` | `CUSTOM` | Runs `awards/verify-rows.sql`, writes the workflow's args file and the excluded rows, and fails the count gate (exit 3) before any agent is spent. |
| `bin/af-award-clauses` | `CUSTOM` | Builds the clause list, the test index and the auditor group files for the clause audit, and checks them. Adds what the calling app does, from `.autofeature/awards/app-does.txt`. |
| `bin/af-award-run-file` | `CUSTOM` | A ready-to-run copy of an award workflow with its args inside (`run.js`), in a new folder per run under `.autofeature/awards/<CODE>/runs/`, so args are never retyped and no run's inputs are overwritten. `--copy`, `--set`, `--add`, `--choices`. |
| `bin/af-award-verify-batch` | `CUSTOM` | The batched row verification outside the workflow: `split` writes blind reader files, `diff` matches and diffs saved reader answers with the workflow's own code (so a fixed row is re-checked without new readers). |
| `bin/af-award-au-diff` | `CUSTOM` | Before re-recording the regression answers of shipped awards: every moved field sorted into money, wording, stamp and other; exit 3 if money moved. Its last line goes in the re-recording's commit. |

---

## Skill Files (`skills/`)

The slash commands. No gstack source — written from scratch to orchestrate all adapted files.

Each command is a folder, `skills/<name>/`, and its slash name is `/autofeature:<name>`. `SKILL.md`
is the main file: the header, the rules that must never be lost, the facts collected as it loads
(`af-context`), and a table of steps. A command over about 200 lines keeps each step in
`steps/<NN>-<slug>.md`, read when that step starts, and lookup material in `reference/`. Every
command answers `--steps` by printing its step list and running nothing. Five commands
(`award-map`, `award-close`, `award-drift`, `fullrun`, `ritchies`) carry
`disable-model-invocation: true`, so only a typed slash command starts them.

| File | Status | Description |
|------|--------|-------------|
| `skills/autofeature/SKILL.md` | `CUSTOM` | Main orchestration. Reads adapted files + orchestrator/ at runtime and spawns the registered agents by name (`autofeature:<agent>`), continuing the same agent from design to implement. Supports automated + checkpoint modes. Pipeline: interrogate → scope-gate → product-review (pre-build) → plan → branch → implement (parallel) → test → review → ship → emit test manifest (Step 10.5). |
| `skills/fullrun/SKILL.md` | `CUSTOM` | Extends autofeature with Railway + Netlify MCP deploy verification. Adds platform detection (Step 2), a counted deploy wait + E2E smoke against real preview URLs (Step 10.6), and PR body preview URL injection. Does not modify the autofeature pipeline's own files. |
| `skills/seo/SKILL.md` | `CUSTOM` | SEO audit + fix command. Audit mode: scans codebase + live site via WebFetch + Netlify MCP, scores against React/Vite/Netlify checklist, produces prioritised findings. Fix mode: implements improvements via autofeature pipeline using seo-architect specialist. Supports Trello card creation for audit findings. |
| `skills/product-review/SKILL.md` | `CUSTOM` | Standalone CEO/PM/flow-walker product review. Runs the product-review Workflow (map → 3 lenses → verify → synthesize) over the whole product (`audit`), a proposed feature (`feature:`), or jumps straight to a fix (`fix:`). Reports prioritized gaps & broken flows, then offers to spin top fixes into autofeature runs or Trello cards. |
| `skills/feature-review/SKILL.md` | `CUSTOM` | Standalone scoped review of the ONE feature under discussion. Captures the feature from conversation context, runs the lean feature-advice Workflow (scan → product advisor ∥ build advisor → synthesize), and returns an opinion + ordered build plan ending in a ready-to-run /autofeature prompt. Advice only — never branches or ships. |
| `skills/market-review/SKILL.md` | `CUSTOM` | Standalone market & fundability review. Captures the product/idea from context (reads the repo README to ground it), runs the market-review Workflow (frame → market ∥ gap ∥ VC → bear case → **citation-verify** → synthesize) with live cited web research, and produces an investment memo answering is-it-useful / market-gap / can-I-get-funding. Saves to `.autofeature/market-review-[date].md`. Advisory only. |
| `skills/do/SKILL.md` | `CUSTOM` | Plain-words entry point — runs `orchestrator/task-router.md` on any task and dispatches (pipeline, another command, or a read-only specialist survey). `route-only` prints the Route Card without running anything. |
| `skills/review/SKILL.md` | `CUSTOM` | Unified entry for the review lenses — `/autofeature:review [product\|feature\|market\|scope] [args]` dispatches to the matching standalone command/methodology (no reimplementation). Single discoverable surface; the four standalones still work. |
| `skills/test/SKILL.md` | `CUSTOM` | Standalone **live acceptance tester** — drives the running app (web via Chrome MCP; iOS sim / Android emulator via computer-use) against a URL + credentials, deriving its own test plan by reviewing what was built (newest Test Manifest + code + live surface). Reports per-flow PASS/FAIL/BLOCKED; offers to hand failures to `/autofeature [skip-product-review] fix:`. Reads `adapted/feature-test.md` + `adapted/feature-test-manifest.md`. Distinct from `agents/test-runner.md` (headless unit/e2e suites). |
| `skills/ui-test/SKILL.md` | `CUSTOM` | **Browser-only acceptance driver for self-seeded test data.** Web only and deliberately — simulators are `test.md`'s job. Seeds the fixture users, mints a session per role via `adapted/browser-session.md` (no password ever enters the browser's input path), verifies identity two ways before driving, then derives its own plan and walks each role's flows in Claude-in-Chrome. Keeps one deliberately-BLOCKED flow that opens the real login screen, so "login is never tested" cannot hide inside a green run. Caches the resolved auth profile to `.autofeature/session-profile.json`. Reports per-flow PASS/FAIL/BLOCKED with screenshots + console/network errors; hands failures to `/autofeature`, never edits app code |
| `skills/copy/SKILL.md` | `CUSTOM` | Copy audit + fix + write command. Audit mode: sonnet surface map → parallel sonnet auditors per surface bucket, findings (file:line · tells · severity · suggested rewrite) saved to `.autofeature/copy-audit-[date].md`. Fix mode: micro-tier in-place string rewrites (opus, edits string literals/JSX text only, preserves interpolation tokens and matched-on strings), verify via re-grep + typecheck, leaves diff uncommitted. Write mode: drafts 2–3 voice-consistent options per string. Reads `adapted/feature-copy-audit.md` + optional `.autofeature/voice.md`. |
| `skills/backend-api-skills/SKILL.md` | `CUSTOM` | **The backend-shape command.** One entry point for getting a backend API into the correct shape: `audit` (read-only violation report, V1–V14, ranked by risk), `create` (greenfield skeleton via `backend/scaffold.md` Blueprint A, or one correctly-shaped domain slice via Blueprint B), `fix` (behaviour-preserving refactor — the pipeline `api-standards` used to own, generalised past one repo). Stack-adaptive: detects framework/ORM/validator/test-runner per `backend/stack-profiles.md` and maps the four layers onto it, rather than assuming Express+Mongoose. Iron Law in `fix`: green baseline before AND identical-green after — a pre-existing route test that had to be edited means behaviour changed. Reads `backend/*.md`, plus `ritchies/conventions.md` when the target is a Ritchies repo and the repo's own `.autofeature/patterns.md` when present (canon outranks the standard). |
| `skills/api-standards/SKILL.md` | `CUSTOM` | **Alias — superseded by `backend-api-skills`.** Forwards there with the Ritchies profile pre-selected, mapping the old grammar (`audit` → `audit`, `<domain>` → `fix <domain>`, `all` → `fix all`, bare → audit-then-offer). Kept so existing muscle memory and scripted invocations keep working. Previously held the refactor pipeline itself; that now lives in `backend-api-skills` fix mode. |
| `skills/award-map/SKILL.md` | `CUSTOM` | Maps one Australian modern award into `rosterio-compliance-service`. NOT the feature pipeline — it borrows only branch/review/ship at the end, because the work is reading an award. **Enumeration-first ordering** (preflight → acquire text → transcribe TOC + sub-clause counts from the Commission's consolidated PDF → read the extract's shape → expressiveness triage → the work list (closure, and `af-award-compare` against the other awards) → author against that FIXED list → scenarios, including blind ones → **semantic verification (7.5)** → **clause audit (7.6)** → **app, manager and live screens (7.7)** → eight checks + review pack → ship → **promote (Step 9.5)**). FOUR hard checkpoints that stop even in `mode:automated`: the transcription, the triage, the human sign-off on the closure + verification report before ship, and promotion to the one deployed database (no staging tier exists — Step 9.5 rehearses on a copy of production, then proves with `rules:same` that what is in force there is what was tested and requires explicit sign-off before an award is considered live). Five Iron Laws, plus three Prohibitions added since (no shipping past a high-confidence semantic defect unresolved; never present a green run as a compliance guarantee; a merged PR is not a live award). Reads `awards/*.md`. |
| `skills/award-verify/SKILL.md` | `CUSTOM` | Standalone, re-runnable semantic verification for an already-mapped award. Pulls every predicate-bearing `rule_*` row across nine tables with `af-award-verify-rows` (`awards/verify-rows.sql`; CURRENT rows only by default, historical-as-of is an explicit opt-in), gates on the count, then runs `workflow-scripts/award-verify.js` on them. Supports `tables:`/`clauses:` filters so a wage-review or award-variation only needs to re-check the rows it actually touched, not the whole award. Called by `award-map.md` Step 7.5, and usable on its own afterward — this is the piece that answers "was a rule read correctly," which coverage/closure structurally cannot. |
| `skills/award-drift/SKILL.md` | `CUSTOM` | Manual, on-demand check for whether a mapped award's own wording has moved since it was last checked — an award variation, not a rate change (rates already flow through free on the next `db:load`, given a current workbook — Step 2b flags when that itself may be stale, since there's no fetch script for the workbooks at all). Re-fetches the award text, diffs clause-by-clause against the previously stored version, names exactly which `rule_*` rows across all ten citing tables are affected, then Step 5 re-authors WITH HISTORY PRESERVED — closes the superseded row's `operative_to` in the source SQL rather than deleting it, since the engine already resolves shifts against `operative_from`/`operative_to` and a blind delete-and-reinsert would silently break historical/backpay pricing. Triggered by a human who suspects a variation landed, not a cron. |
| `skills/award-audit/SKILL.md` | `CUSTOM` | Read-only audit of an award already mapped, against the principles the method holds today. Writes nothing. |
| `skills/award-clause-audit/SKILL.md` | `CUSTOM` | Coverage check run from the award inward: every published clause gets exactly one verdict, merged into a work list. Script `workflow-scripts/award-clause-audit.js`, inputs built by `af-award-clauses`. |
| `skills/award-close/SKILL.md` | `CUSTOM` | Drives an already-mapped award's `Pending:` backlog to zero, ordered by which gaps under-pay. Resumable. |
| `skills/award-scenarios/SKILL.md` | `CUSTOM` | Prices whole employment situations and reasons from the award's own words about whether the pay is right. Script `workflow-scripts/award-scenarios.js`. |
| `skills/award-ui/SKILL.md` | `CUSTOM` | Drives an award's rules through the manager screens in a real browser and checks what the screen shows against what the engine decided. |
| `skills/ritchies/SKILL.md` | `CUSTOM` | Ritchies-platform wrapper over the autofeature pipeline. Hard-wires the four repos (`ritchies-platform-api`/`-web`, `ritchies-mobile`, `ritchies-android`) instead of the generic cross-repo-detect; always scaffolds the API first + freezes the contract via `api-contract-broker`, then asks which clients (web/iOS/Android) to fan out. Loads `ritchies/conventions.md`, enforces each repo's deliberate conventions (no Retrofit/Koin on Android, no react-query on web, iOS-parity mobile, four-pillar RBAC, employee-number auth). Adds Steps 1.5 (design ingest), 1.6 (design fit) and 10.6 (design parity); overrides base Steps 4/5b/6/7b/8 only; everything else runs from the autofeature pipeline's own step files. **Step 6 now carries the per-repo deploy-trigger table:** merging `main` auto-deploys the API and web, does nothing on Android, and starts an **App Store Connect build** on iOS — so iOS ships on its branch with the PR left open, and merging is a release decision the user makes. Step 8's iOS verification delegates to `skills/ritchies-ios-test/SKILL.md`. |
| `skills/ritchies-ios-test/SKILL.md` | `CUSTOM` | **iOS build + simulator verification for a machine with no Xcode.** `ritchies-mobile` cannot be compiled on the Linux box the pipeline runs from, so iOS verification is a hand-off to a Claude session on the Mac, and this is the protocol for doing that reliably: push first and name the exact SHA in every message; pick the Mac **by machine name, never by project name** (a project-named session is not hardware — this already cost four unanswered messages and a wrong report to the user); demand the compile result on its own before any fixing or testing; name the risks already checked against the house pattern so a helpful session doesn't 'fix' working code off-pattern; flag undeployed endpoints, which 404 against dev. Drives the simulator through `simctl` (device lifecycle, deep links, permissions, log stream) and **XCUITest** (UI taps and assertions by accessibility identifier) — **never by controlling the screen**: pixel-clicking fails silently when it lands on the wrong element, so a mis-driven pass reads exactly like a real one, and screenshots are evidence rather than the control mechanism. An element that cannot be addressed by name is a finding — add an accessibility identifier instead of falling back to coordinates. Ends on one of four verdicts — built+simulator-verified / built+tests-green / compile-checked-only / never-compiled — bound to the SHA it applies to. Encodes the traps: cross-session delivery fails silently in BOTH directions (never write down a peer result you have not received), a test filter matching the FILENAME can match zero tests and read as zero failures, `swiftc -typecheck` is blind to the project file, and 401-vs-404 is the cheapest deploy probe. |
| `skills/patterns/SKILL.md` | `CUSTOM` | Coding-canon command. Audit mode: sonnet surface map → 4 parallel sonnet census groups (structure/handlers · validation/auth + helper hunt · errors/logging + dead scaffolding · data access/dates), report to `.autofeature/patterns-audit-[date].md` + DRAFT `.autofeature/patterns.md`. Establish mode (always interactive): resolve `⚖ PROPOSED` decisions, activate canon, wire enforcement (eslint ratchet / husky pre-push / local `patterns check` offer / dead-scaffolding removal). Check mode: diff-scoped conformance (also runs at pipeline Step 9b2). Fix mode: hands one drift area to `/autofeature` with `[skip-product-review]`. Reads `adapted/feature-patterns-audit.md`. |
| `skills/scope/SKILL.md` | `CUSTOM` | Runs only the scope-gate step and reports the tier (micro, single-layer, cross-stack, cross-repo). |

---

## Specialist Agents (`agents/`)

Registered plugin agents. Spawned by name with the `Agent` tool (`subagent_type: "autofeature:<name>"`); each file's header sets its tools, model, effort and turn limit. The spawn prompt carries only the job.

| File | Status | Description |
|------|--------|-------------|
| `agents/express-mongo-architect.md` | `CUSTOM` | Backend specialist: Express routes/controllers/middleware, Mongoose models, validation, integration tests |
| `agents/react-architect.md` | `CUSTOM` | Web frontend specialist: components, hooks, routing, forms, React Query, RTL tests |
| `agents/react-native-architect.md` | `CUSTOM` | Mobile specialist: screens, navigation, Platform.OS, permissions, native modules, lists |
| `agents/swift-architect.md` | `CUSTOM` | Native Apple platform specialist (Swift, SwiftUI) for iOS, macOS and watchOS |
| `agents/kotlin-compose-architect.md` | `CUSTOM` | Native Android (Kotlin + Jetpack Compose) specialist. Stack-generic since 1.55.0: it detects the repo's own style and matches it. Cites the neutral `rcosteira79/android-skills` (compose/coroutines/flows/testing/gradle) for idiom depth. The Ritchies app's rules live in `ritchies/android-conventions.md`. |
| `agents/mongo-data-modeler.md` | `CUSTOM` | Schema design, index strategy, query plan review, migration plan |
| `agents/api-contract-broker.md` | `CUSTOM` | Cross-repo contract reconciliation when backend + frontend(s) are touched in one run |
| `agents/seo-architect.md` | `CUSTOM` | SEO specialist — implements prerendering (vite-plugin-prerender/vite-ssg), react-helmet-async per-route meta tags, sitemap, robots.txt, Netlify canonical redirects/_headers, JSON-LD structured data; flags OG image, copy, and dynamic route decisions to user |
| `agents/product-strategist.md` | `CUSTOM` | Product reviewer personas — CEO lens (value/differentiation/coherence/opportunity cost), PM lens (job-to-be-done, missing capabilities, edge/empty states), flow-walker lens (traces journeys through the code for dead-ends/broken round-trips). Severity rubric + structured output contract; operational prompts live in feature-product-review.md |
| `agents/market-analyst.md` | `CUSTOM` | Market-review persona — usefulness & demand (painkiller-vs-vitamin, demand signals) and market sizing (bottom-up + top-down TAM/SAM/SOM) with cited web research and confidence flags |
| `agents/market-gap-analyst.md` | `CUSTOM` | Market-review persona — competitive landscape (direct/substitute/adjacent), white space, the wedge, moat & copyability, why-now; sourced. Flags "no competitors" and feature-not-a-company traps |
| `agents/vc-analyst.md` | `CUSTOM` | Market-review persona — fundability: venture-scale test, business model/unit economics sketch, stage traction bar, sourced comparable raises, partner objections, verdict (stage/check/valuation/milestones, or alt funding if not VC) |
| `agents/bear-case-analyst.md` | `CUSTOM` | Market-review persona — adversarial skeptic. Builds the case to pass, stress-tests the other analysts' claims (inflated TAMs, graveyards, illusory moats, cherry-picked comps), names kill-shots, writes an 18-month pre-mortem. The quality gate against happy-path market analysis |
| `agents/test-runner.md` | `CUSTOM` | Test execution proxy — keeps multi-MB test logs out of orchestrator context, returns <2KB summary |
| `agents/planner.md` | `CUSTOM` | Planning agent (Read, Glob, Grep, Edit, Write) — follows `adapted/feature-plan.md`, writes `## Implementation Plan` into the Feature Brief itself and returns a 300-word summary with its open questions, so the plan is not typed out twice |
| `agents/stack-surveyor.md` | `CUSTOM` | Read-only survey agent (Read, Glob, Grep) — answers "how does this repo do X" questions from `/autofeature:do`, judged against the matching architect's standards, with file:line citations |
| `docs/agents.md` | `CUSTOM` | Roster, invocation pattern, parallel fan-out usage. Kept outside `agents/` so it is not registered as an agent. |

---

## Backend Standard (`backend/`)

The portable backend API standard, extracted from the Ritchies API conventions and generalised so it applies to any backend. Read by `skills/backend-api-skills/SKILL.md` in every mode.

| File | Status | Notes |
|------|--------|-------|
| `backend/api-standard.md` | `CUSTOM` | The authoritative standard, stated stack-neutrally. Iron Law (business logic lives in a layer that does not know HTTP exists) → the four layer contracts as explicit MAY / MUST NOT lists → reuse-before-extract and shared-helper extraction → cross-cutting contracts (central error funnel, boundary validation, **route-level guards vs resource-scoped checks**, server-authored verdicts) → the two-tier test contract → the **V1–V14 violation catalogue** with per-stack tells and 🔴/🟡/🟢 severity → the verify gates including the identical-green rule. Closes with what it deliberately does NOT dictate (directory names, framework, repository layer, REST shape) so it can't be misread as a style guide. |
| `backend/stack-profiles.md` | `CUSTOM` | Detection-before-generation. A runnable detection block (framework / data layer / validator / test runner / existing layering), the rule that ambiguity STOPS the run, layer-mapping tables for Express·Fastify·NestJS·Koa × Mongoose·Prisma·TypeORM·Knex (including the per-ORM V1 tell and the Nest DI exception to the function-module rule), command discovery where **CI outranks `package.json` scripts**, a thinner-guidance path for non-Node backends, and the authority order: repo `patterns.md` > the standard > what existing files happen to do. |
| `backend/scaffold.md` | `CUSTOM` | The two `create` blueprints. **A: greenfield skeleton** — app/entrypoint split (route tests depend on it), central error handler registered last, typed domain errors, the auth seam and single access resolver, central config, health + readiness, a test harness proven green in both tiers, the four gate commands, then the first domain slice; plus an explicit NOT-in-the-spine list (logging framework, rate limiting, OpenAPI, containerisation, CI) so a scaffold doesn't become a framework nobody chose. **B: domain slice** — files in dependency order, the reuse pass that runs *before* generation, and a definition of done that includes registering capability keys (a capability that exists only in code is a deploy-time outage). |

---

## Ritchies Platform (`ritchies/`)

Project-specific reference consumed by `skills/ritchies/SKILL.md`.

| File | Status | Description |
|------|--------|-------------|
| `ritchies/design-ingest.md` | `CUSTOM` | Claude-design HTML ingestion methodology, read by `/autofeature:ritchies` Step 1.5 + 10.6. Phase 1 (Ingest): RENDER the exports (Chrome DevTools MCP — the flows are only legible rendered, not grepped) at a phone viewport, screenshot every frame + `take_snapshot` for structure, click through interactive elements to reveal loading/empty/error/sheet states, group role/level variants, and emit a **Design Flow Map** (`.autofeature/designs/<feature>-design-<date>.md` + `design-shots/`) = ordered screens, states, access-level variant table, UI-implied data model, open design questions. Phase 2 (Parity): after ship, drive the built app + screenshot the same flows + report per-screen PASS/DIVERGES/MISSING (advisory). Prefers `- Standalone.html`; never guesses flows or picks between design options. Before rendering, checks the pack is complete (every `dc-import` component and local file present; a cited governance document asked for). |
| `ritchies/design-fit.md` | `CUSTOM` | Design fit, read by `/autofeature:ritchies` Step 1.6. Checks a stakeholder's design (or a text idea) against the app as it is today: one read-only `stack-surveyor` per Ritchies repo, run on a fetched detached copy of `origin/main` (`origin/staging` where ahead) rather than the user's checkout, finds what already exists for each Flow Map screen, element and rule, then every element is sorted REUSE / EXTEND / NEW / HOUSE RULE / CONFLICT / UNCLEAR. Conflicts are the Ritchies-specific ones (navigation, duplicate features, access by title or level or by a scope the model can't express, data with no source, platform split, auth, a rule only another system can enforce, too big for one feature, split in dependency order), each with a proposed adaptation. Writes `## Fit against the app today` and `## Agreed build` into the Flow Map and plain-English questions to `<feature>-stakeholder-questions-<date>.md`; stops on any conflict in both modes. `## Agreed build` outranks the literal mockup for the architects, and parity reports an agreed difference as ADAPTED. |
| `ritchies/conventions.md` | `CUSTOM` | Per-repo conventions for the four Ritchies repos — shared invariants (employee-number JWT auth, four-pillar RBAC, `/api/<domain>` plain-JSON, capability-authority + 1-7 level), the exact new-feature file footprint in each repo, the Announcements reference feature, and the Brand standard (style guide V15 as authority, one blue `#0039A6` everywhere, sourced accents with computed foregrounds, SOON honesty rules), the cross-client UX state standard, and the per-repo test conventions (all four repos have tests). Fed to every architect the ritchies command spawns. |
| `ritchies/android-conventions.md` | `CUSTOM` | The `ritchies-android` rules that used to sit in the Kotlin agent: OkHttp string-path `ApiClient` (no Retrofit), `remember { <Feature>Store(scope) }` state holders (no Hilt/Koin/repository), `when`-driven nav wired into `DashboardScreen` (no Navigation-Compose), co-located `@Serializable` DTO+domain+`toDomain()`, build via `:app:assembleDebug` (SDK+JDK17). `ritchies/conventions.md` wins where the two disagree. |

---

## Award Mapping (`awards/`)

Domain reference consumed by `skills/award-map/SKILL.md`. Not project-specific in the Ritchies sense — it targets one repo (`rosterio-compliance-service`) but the methodology is per-award.

| File | Status | Description |
|------|--------|-------------|
| `awards/gap-axes.md` | `CUSTOM` | **The loop-killer.** The eight enumeration axes that turn "are there gaps?" from a question an agent answers differently every time into one command returning a list. Each axis enumerates a universe from OUTSIDE the database (award TOC, transcribed sub-clause counts, `fwc_penalty` rows, published allowances, coverage provenance, `fwc_clause` text, engine routes, residual dispositions) and requires every member to carry a disposition. Carries the MA000004 post-mortems each axis exists for (cl 15.2 hidden inside a `partial`, cl 21.3 hidden inside a `modelled`, cl 11.3 recorded from recollection, nine unreachable engines), the three-way finding classification (unread = work / inexpressible = ledger entry / open reading = interpretation setting), the `enumeration.ts` manifest format, and the `scripts/closure.ts` one-command spec. Closes with the explicit boundary: the axes prove coverage, never correctness — that's `verify-workflow.md`'s job. |
| `awards/rule-tables.md` | `CUSTOM` | What the `rule_*` vocabulary can and cannot say, table by table, as the reference for the expressiveness triage. Field-level predicates for `rule_condition`/`rule_span`/`rule_clause_group`, the CLOSED `CHECK`-constrained vocabularies (`rule_roster.kind` and its 22 values, `trigger`, `unit`, `accrual_method`, `overtime_consequence`), and the named concepts with no kind today (broken shifts, sleepovers, on-call, annualised salary, RDO work cycles, TOIL). States the all-purpose-allowance refusal as the most consequential capability gap. |
| `awards/service-conventions.md` | `CUSTOM` | `rosterio-compliance-service` conventions — the `fwc_*` / `rule_*` boundary, lookup-not-calculation, the `src/awards/<CODE>/` file layout in `rules-load.sh` order, doctrine (422-never-zero, published vs derived, closed vocabularies, unevaluated ≠ compliant, nobody writes to the award layer), what is already award-agnostic (all 155 awards' rates preloaded), and the four known MA000004 hardcodes a new award must fix (`ORDINARY_WEEK_HOURS`, the numeric-level regex, and the two hardcoded `AWARD` consts in the test suite). |
| `awards/verify-workflow.md` | `CUSTOM` | **Semantic verification** — the reasoning behind `workflow-scripts/award-verify.js`, the check closure can't provide. Two agents independently re-derive every predicate-bearing row's structured fields, across nine tables (`rule_condition`, `rule_span`, `rule_overtime_threshold`, `rule_junior_band`, `rule_allowance`, `rule_roster`, `rule_leave`, `rule_break_placement`, `rule_break_entitlement`), from `clause_text` alone, blind to the shipped row and to each other; a plain-code diff flags disagreement; a third agent argues the shipped row is wrong, once per distinct dispute. Handles agent failure explicitly (`unresolved`, distinct from `cleared`) rather than letting a dropped verdict silently vanish from the tally. Read by `skills/award-verify/SKILL.md` and invoked as Step 7.5 of `award-map.md`. Ends with an explicit ceiling: raises confidence, doesn't retire the risk. |
| `awards/clause-audit-workflow.md` | `CUSTOM` | The method behind `workflow-scripts/award-clause-audit.js`: one verdict per clause, derived from the clause's own words. |
| `awards/scenario-workflow.md` | `CUSTOM` | The method behind `workflow-scripts/award-scenarios.js`. |
| `awards/verify-rows.sql` | `CUSTOM` | The one query `af-award-verify-rows` runs: the current predicate rows of an award, the service's own count of them, and every excluded row with its reason. One `FROM rule_xxx` per line, because a test in the service reads the table list from this file. |
| `awards/data-requirements.md` | `CUSTOM` | Every `Pending:` names which existing channel will carry the fact it is waiting on. |

---

## Orchestrator Helpers (`orchestrator/`)

Decision logic the orchestrator reads at runtime. Edit to change scope/coordination/skill behavior without touching the main command file.

| File | Status | Description |
|------|--------|-------------|
| `orchestrator/task-router.md` | `CUSTOM` | Triage before the pipeline — classifies a free-form request's intent (build/fix/investigate/audit/test/review/award), resolves the target repo by project signature (asks when ambiguous), routes to an existing command or a read-only **specialist survey** (the stack's architect, `Mode: survey`, with surface checklists for styles/navigation/networking/state/a11y/perf), assigns the model per model-tiers.md, and emits a Route Card. Used by the autofeature pipeline's Step 0.75 and `/autofeature:do` |
| `orchestrator/scope-gate.md` | `CUSTOM` | Classifies feature into micro / single-layer / cross-stack / cross-repo before fan-out |
| `orchestrator/decisions.md` | `CUSTOM` | What a run settles by itself and what it always asks (merge, deploy, spend, delete, production data), what happens after an audit, and how to ask |
| `orchestrator/project-file.md` | `CUSTOM` | The two files that carry facts between runs: `<repo>/.autofeature/project.md` (how the product runs and ships, lessons) and `~/.autofeature/owner.md` (how the person likes to work). Keys, order, who writes them |
| `orchestrator/cross-repo-detect.md` | `CUSTOM` | Finds sibling `*-api`/`*-mobile`/`*-desktop`/`*-cms`/`*-website` repos under `~/dev/` |
| `orchestrator/skill-wiring.md` | `CUSTOM` | When to invoke Plan / Explore subagents and security-review / simplify / frontend-design skills |
| `orchestrator/ardour-pack.md` | `CUSTOM` | What the Ardour plugin (the design and requirements team's, which writes no code) hands to developers, and what each command does with it. Recognises its four developer-facing outputs: a **handoff pack** (started as a build by the pipeline's Step 0.6: ready or draft, nothing-to-build, a drift check of each repository against the commit Ardour read, unchecked facts verified in the context scan, the pack's brief and Flow Map loaded so no decision is asked twice, and a table of what each pipeline step does differently), its **acceptance checks** (the plan spine for `/autofeature:test`, reported by AC number), a **sizing request** (answered row by row by `/autofeature:scope`, for a developer to confirm) and a **developer check** (a read-only survey answering right / wrong / not sure per statement). The Ardour workspace is never written to. Read by the task router's Step 0, the pipeline, `/autofeature:scope` and `/autofeature:test` |
| `orchestrator/trello-scope.md` | `CUSTOM` | Trello card fetch (via MCP), technical scope generation, and comment posting. Invoked when a `trello.com/c/` URL is detected in the feature request. |
| `orchestrator/model-tiers.md` | `CUSTOM` | Model-tier (cost/quality) policy — pins each spawned agent / Workflow phase to sonnet (floor) or opus so the fan-out doesn't all run on the session model. Base tiers + escalation rules (E1 cross-repo, E2 high-risk surface, E3 destructive data change, E4 unclear design) + failure escalation (2nd retry on opus), recorded per run as a Model Plan in the Feature Brief. Profiles economy/balanced/quality + per-run `model:` override. Referenced by every command that fans out. |
| `orchestrator/run-limits.md` | `CUSTOM` | Limits on slow commands, waits and repeating cycles: a time limit and a log for every test or build, a deadline for every wait, caps on fix and review rounds, counts kept in the checkpoint file. Every command, agent and methodology file follows it. |

---

## Checks (`evals/`)

| Path | Status | Description |
|------|--------|-------------|
| `evals/route-*/`, `evals/README.md` | `CUSTOM` | Router cases for `claude plugin eval`: requests with a known right answer. See `evals/README.md` for how to run them. |
| `evals/steps-*/` | `CUSTOM` | One case per command: `/autofeature:<name> --steps` must load the command and print its own step list without starting anything. Proves every slash name still resolves. |
| `evals/stuck/` | `CUSTOM` | Five small repos whose tests hang, never exit, fail the same way, wait on a server that never comes, or are slow but healthy, plus `check.sh`, which runs one through a real session and measures what happened. |

---

## How to Make Changes

**To tweak a methodology (e.g., change how planning works):**
→ Edit the relevant `adapted/` file

**To change the orchestration pipeline:**
→ Edit the step's file in `skills/autofeature/steps/`. Rules that hold for the whole run are in `skills/autofeature/SKILL.md`. Keep the step file names: other commands read them by path.

**To change a specialist's behavior (e.g., how the backend architect designs routes):**
→ Edit the relevant `agents/*.md` file

**To change scope classification or cross-repo detection rules:**
→ Edit the relevant `orchestrator/*.md` file

**To add a new specialist agent:**
1. Create `agents/<name>.md` with a header that names `description`, `tools`, `model`, `effort` and `maxTurns` (`claude plugin validate .` must pass with no warnings)
2. Add it to the `docs/agents.md` roster
3. Wire it into the autofeature pipeline at the appropriate step (`skills/autofeature/steps/`)
4. Add a row to this MANIFEST

**To add a new tech stack:**
→ Add stack-specific sections to each `adapted/` file that currently has stack sections; create a new `agents/<stack>-architect.md` if a specialist is warranted

**To sync with upstream gstack changes:**
1. Re-extract the relevant `source/` file from the new gstack version
2. Diff it against the current `source/` file
3. Apply relevant changes to the corresponding `adapted/` file manually
4. Update the `extracted:` date in the source file's frontmatter
5. Update this MANIFEST if anything changed structurally

---

## What Was Removed from gstack Sources

Intentionally excluded from adapted files:

| Feature | Reason |
|---------|--------|
| gstack bin references (`gstack-slug`, `gstack-review-log`, etc.) | Requires gstack installed |
| `{{PLACEHOLDERS}}` (PREAMBLE, BROWSE_SETUP, etc.) | Requires gstack template compiler |
| Greptile PR review integration | External service dependency |
| Eval suites (LLM-as-judge) | gstack-specific test infrastructure |
| Review dashboard | Requires gstack state files |
| Adversarial review (specialist subagents) | gstack multi-agent infrastructure |
| Learnings search/log (`~/.gstack/` state) | gstack state directory |
| Document-release auto-invoke | Separate gstack skill dependency |
| Worktree parallelization | gstack parallel agent infrastructure |
| VERSION file management (4-digit format) | gstack versioning convention |
| gstack metrics logging | gstack analytics |
| Startup diagnostic mode (office-hours) | Not needed for feature building |
| Codex outside voice | Requires OpenAI Codex CLI |
| Design review phases (`/plan-design-review`) | Out of scope |
| Browser QA (`/qa`) | Unit tests only |
| Plan-CEO review (scope modes, 11 sections) | Too heavy for this use case — error mapping and shadow paths extracted instead |
| gstack freeze/hook mechanism | Requires gstack hooks in settings.json |
| Retro / metrics tracking | Separate concern |
| Document release | Separate concern |

---

## What Was Added Beyond gstack Sources

Additions not in any gstack source:

| Addition | File | Purpose |
|----------|------|---------|
| Railway + Netlify deploy verification | `adapted/feature-deploy-verify.md` + `skills/fullrun/SKILL.md` | Post-ship preview deploy polling, Railway log health check, E2E smoke against real Netlify preview URLs, PR body enrichment with preview links |
| CEO/PM/flow-walker product review (pre-build) | `adapted/feature-product-review.md` + `agents/product-strategist.md` + `skills/product-review/SKILL.md` | Multi-agent **Workflow** that maps the product, fans out three product lenses, adversarially verifies broken-flow/gap claims against the code, and synthesizes a prioritized report — finds product gaps before building. Runs pre-build in /autofeature (Step 4.5) and standalone via /autofeature:product-review |
| Scoped single-feature review (opinion + build advice) | `adapted/feature-advice.md` + `skills/feature-review/SKILL.md` | Lean **Workflow** (scan → product advisor ∥ build advisor → synthesize) that reviews only the feature under discussion and returns an opinionated recommendation + build plan. Standalone via /autofeature:feature-review — the "should we / how?" step before /autofeature builds it |
| Market & fundability review | `adapted/market-review.md` + `agents/market-analyst.md` + `agents/market-gap-analyst.md` + `agents/vc-analyst.md` + `agents/bear-case-analyst.md` + `skills/market-review/SKILL.md` | **Workflow** with live cited web research + adversarial bear case → managing-partner investment memo. Answers is-it-useful / market-gap / can-I-get-funding. Standalone via /autofeature:market-review — the business/market lens before product & build |
| Citation-verify hardening (market-review) | `adapted/market-review.md` + `skills/market-review/SKILL.md` | A **Verify phase** (Phase 3.5) re-fetches each cited URL with WebFetch and classifies it confirmed/unconfirmed/dead (+stale); the memo downgrades + tags `⚠ unverified` figures and shows a `Sources cited: N · X✓/Y⚠/Z✗` trust line. Closes the hallucinated-comp risk that sourcing + the bear pass alone didn't. Funding-comps-first, cap via `maxVerify` (default 6), skipped offline |
| Fail-fast on empty subject (feature-review) | `workflow-scripts/feature-review.js` + `skills/feature-review/SKILL.md` | Command STOPs and asks when no feature is resolved; the script backstops by refusing to start when `feature` or `repo` is missing or the literal string `'undefined'` — so the lens never spends agents emitting generic advice dressed as scoped advice |
| Unified review surface | `skills/review/SKILL.md` | `/autofeature:review [product\|feature\|market\|scope]` routes to the existing lenses — one discoverable name instead of four co-equal commands (addresses the product-review "command sprawl" finding); standalones retained as aliases |
| Plugin folder | all `skills/*/SKILL.md`, "Plugin files" section | Each command names the plugin's folder as `${CLAUDE_PLUGIN_ROOT}`, which Claude Code fills in when the command loads, so nothing is run to find it and it works in a session with no shell. Files read at runtime still say `$AUTOFEATURE_HOME`, which the command defines as the same folder. A clone is used with `claude --plugin-dir <clone>`. |
| Checkpoint/resume capability | `skills/autofeature/SKILL.md` | Resume interrupted feature builds |
| React Native specific design checks | `adapted/feature-design-check.md` | RN has different design concerns than web |
| Swift/SwiftUI design checks | `adapted/feature-design-check.md` | iOS-specific accessibility + layout patterns |
| Missing UI states category | `adapted/feature-design-check.md` | Loading/empty/error states are common omission |
| Stack-specific debug commands | `adapted/feature-investigate.md` | Cache clearing, simulator reset, Metro bundler |
| Methodology reference table | `skills/autofeature/SKILL.md` | Single place to see which file does what |
| Stack-specialist agent fleet | `agents/*.md` | Parallel design + implementation across backend/web/mobile |
| Scope gate (micro/single/cross-stack/cross-repo tiers) | `orchestrator/scope-gate.md` | Avoid spawning 5 agents for a 1-file change |
| Cross-repo coordination | `orchestrator/cross-repo-detect.md` | Detect sibling `*-api`/`*-mobile` repos and ship coordinated PRs |
| Test-runner subagent | `agents/test-runner.md` | Keep multi-MB test logs out of orchestrator context |
| Plan + Explore subagent delegation | `orchestrator/skill-wiring.md` | Outsource planning and context-gather to built-in subagent_types |
| security-review + simplify skill wiring | `orchestrator/skill-wiring.md` | Reuse existing skills inside the pipeline |
| frontend-design skill wiring | `orchestrator/skill-wiring.md` | Polished UI for new components, not generic AI aesthetics |
| Live acceptance testing (drive the real app) | `skills/test/SKILL.md` + `adapted/feature-test.md` | `/autofeature:test` — opens the running app (web via Chrome MCP; iOS sim / Android emulator via computer-use), logs in with a URL + credentials, **derives its own test plan by reviewing what was built**, walks the whole product or a subset of flows, and reports per-flow PASS/FAIL/BLOCKED with screenshots + console/network errors. Complements (does not replace) the headless `test-runner` |
| "What was built" Test Manifest | `adapted/feature-test-manifest.md` + `skills/autofeature/steps/10-5-test-manifest.md` | autofeature documents exactly what each run built as a structured, re-runnable acceptance spec at `.autofeature/tests/[slug]-[date].md` — the precise hand-off from building to testing, consumed by `/autofeature:test` |
| Model-tier cost control | `orchestrator/model-tiers.md` + `model:` pins at every spawn site (`skills/autofeature/`, `feature-advice.md`, `feature-product-review.md`, `market-review.md`, `scope.md`, `product-review.md`, `seo.md`, `feature-test.md`, `feature-deploy-verify.md`, `skill-wiring.md`) | Stops the whole fan-out inheriting an expensive session model. Each `Agent()`/Workflow `agent()` carries an explicit tier (floor Sonnet; fixed Opus for the bear-case gate, market memo, copy rewrites). `/autofeature` raises specific tasks to Opus per run via a Model Plan written after the scope gate (cross-repo, high-risk surface, destructive migration, unclear design, or repeated failure). One editable policy file; per-run `model:` override |
| Reading the Ardour plugin's outputs | `orchestrator/ardour-pack.md` + `skills/autofeature/steps/00-6-ardour.md` + a "Started from an Ardour handoff?" paragraph in Steps 2, 3, 4, 4.5, 5, 8, 10, 10.5 and 10.7 and in the Ritchies Steps 1.5, 1.6 and 10.6 + `orchestrator/task-router.md` Step 0 + `skills/scope/SKILL.md` + `skills/test/SKILL.md` + the `ardour_workspace` setting | The design and requirements team's handoff starts a build directly: `/autofeature checkpoint: build <feature> from the Ardour handoff at <path>`. The pack's brief, Flow Map, checks and decisions are loaded as they are, so the interrogation questions and anything already decided are not asked again. Of a draft pack only the settled part is built, and the client's open questions are never guessed. What `decisions.md` says to assume is assumed and listed, and the release question is always asked. Their sizing request and developer check are answered in the shape they asked for. Their folder is never written to |
| Repo coding canon (patterns) | `adapted/feature-patterns-audit.md` + `skills/patterns/SKILL.md` + `skills/autofeature/steps/` (Steps 2a/2b, 5b, 7b, 9b2, 10a write-back, PR body + final output lines) + `orchestrator/skill-wiring.md` + the four `agents/*-architect.md` "Patterns file first" paragraphs | `/autofeature:patterns` — census a repo's de-facto conventions into `.autofeature/patterns.md`, resolve contested calls with the user, then enforce: specialists receive the canon (Canonical overrides repo sampling — fixes the amplifier where "match the repo" replicates the drifted majority), every pipeline review diff-checks against it, ship appends new decisions in the same PR. Per-repo file, fleet-generic skill |
