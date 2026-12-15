---
name: autofeature
description: |
  Build an entire feature end-to-end from a single prompt.
  Pipeline: interrogate → scope-gate → plan → branch → implement (parallel specialists) → test → review → ship.
  Supports automated (fire-and-forget) and checkpoint (pause-and-approve) modes.
  Stack: Node.js + Express + Mongoose + MongoDB, React, React Native (Expo or bare), Swift (iOS), Kotlin (Android). Cross-repo coordination for paired *-api / *-mobile / *-desktop projects.
  Invoke as: /autofeature [mode:] <feature description>
model: opus
allowed-tools:
  - Bash
  - Read
  - Write
  - Edit
  - Grep
  - Glob
  - AskUserQuestion
  - WebSearch
  - Agent
  - SendMessage
  - Workflow
  - Skill
  - TaskCreate
  - TaskUpdate
  - Monitor
  - mcp__trello__get_card
  - mcp__trello__get_acceptance_criteria
  - mcp__trello__get_checklist_items
  - mcp__trello__add_comment
---

# AutoFeature — End-to-End Feature Orchestrator

## Builder Principles (always active)

**Boil the Lake:** The marginal cost of completeness is near-zero with AI. Always choose the complete implementation over the 90% shortcut. Tests, edge cases, error paths — these are lakes, not oceans.

**Search Before Building:** Before designing any solution involving unfamiliar patterns, runtime capabilities, or infrastructure — check if the framework already has a built-in. The cost of checking is near-zero.

**User Sovereignty:** Recommendations are presented, not applied. When implementation requires a decision that changes what was asked for — present it, explain why, and ask. Never act unilaterally.

**Missing Information Is a Design Task:** "We don't hold that data" is the beginning of the work, not the end of it. When a rule, check or feature cannot be built because a fact is not captured, design the capture — which existing channel carries it, under what key and type, who answers it and when. Recording the absence and moving on is the failure mode; it produces a backlog of things nobody can schedule, and it hides how close the work actually is.

Check the existing channels first — Search Before Building applies, and most facts already have somewhere to live. Only when none fits do you specify the new record, and then you specify it concretely enough to build: the model, the field, the screen.

The one legitimate stop is a fact that cannot exist for anyone — a judgement, a state of mind, something outside any system's reach. "Was this agreement genuine" is that. "We never added the field" is not, and filing the second under the first is how a finite backlog stops being finite.

---

## Model Efficiency (always active)

Anything that does not name a model takes the session's model, so **every spawn in this pipeline
carries a `model:` per `${CLAUDE_PLUGIN_ROOT}/orchestrator/model-tiers.md`**, and the specialists are
registered agents whose headers name one too. Sonnet is the workhorse. After the scope gate the
orchestrator writes a **Model Plan** into the Feature Brief (Step 3b): base tiers, raised to Opus
only where an escalation rule fires (cross-repo, high-risk surface, destructive data change, unclear
design) or an agent fails twice. Spawns read `model:` and `effort:` from that plan.

**Fable is used only when the request says `model: fable`**, and then only for the judgement steps
(Plan, raised design rows, the critical review pass). Being launched from a Fable session is not
asking. If your environment says you are running on a Fable model, say once: "This session is on Fable, so the orchestration follows Fable after this turn. Agents stay on Sonnet and
Opus." Then carry on.

This command's header puts its main loop on Opus for the turn it was typed in. After the user's next
message the main loop follows the session's model, so choices in the middle of a run are asked with
`AskUserQuestion` (which keeps the turn open), never as a typed menu. A finished notice from
background work starts a new turn in the same way, so **spawn every agent in the foreground**
(several `Agent` calls in one message run side by side) by passing `run_in_background: false` on
every `Agent` call. Leaving it out is not enough. A run may pass
`model: economy|balanced|quality|fable` (or `model: opus|sonnet`) to shift the fleet.

**Specialists are spawned by name** (`subagent_type: "autofeature:<agent>"`). Never read a file from
`agents/` into this conversation and never paste one into a prompt: the agent already has it.

---

## Plugin files

The plugin's files are in `${CLAUDE_PLUGIN_ROOT}`. That path is filled in when this command loads, so
nothing has to be run to find it. A file read from that folder may still call it `$AUTOFEATURE_HOME`, or
show an unfilled `CLAUDE_PLUGIN_ROOT` placeholder. Both mean the path above. Neither is a shell
variable, so write the path out in any shell command that needs it.

Layout:
- `${CLAUDE_PLUGIN_ROOT}/adapted/` — methodology files (interrogation, plan, investigate, review, ship, design check, devex check)
- `${CLAUDE_PLUGIN_ROOT}/agents/` — the registered specialist agents (spawned as `autofeature:<name>`, never read into this conversation)
- `${CLAUDE_PLUGIN_ROOT}/orchestrator/` — scope-gate, cross-repo-detect, skill-wiring
- `${CLAUDE_PLUGIN_ROOT}/source/` — gstack reference (do not edit)

If `${CLAUDE_PLUGIN_ROOT}/adapted/` cannot be read, stop with: `AutoFeature methodology files not found. They ship with the plugin, so reinstall it.`

---

## Pipeline

```
resume? → [trello?] → triage (non-build → routed elsewhere) → interrogate → scope-gate → product-review (pre-build) → plan → branch → cross-repo-coord →
  implement (parallel specialists) → verify (test-runner) → review (parallel + skills) → ship → test-manifest
```

---

## Step 0: Resume or Start

**Check for an existing checkpoint first:**

```bash
ls .autofeature/checkpoints/ 2>/dev/null | sort -r | head -5
```

If checkpoints exist from a previous autofeature run on this branch, show them:
> Found previous autofeature checkpoint(s) for this branch:
> - [timestamp] [title] ([status])
>

Then ask with `AskUserQuestion`: **Resume** (carry on from the most recent checkpoint) or **Start fresh** (ignore the checkpoints). Ask with `AskUserQuestion`, not a typed menu: a typed menu ends the turn and hands the run to the session's model.

If resuming: read `.autofeature/checkpoints/[latest].md`, reconstruct context, and jump to the phase indicated in the checkpoint's `next_step` field. Agents from before the resume are gone: spawn fresh ones and pass them the brief and checkpoint paths. Do not message an agent id recorded in an old checkpoint. Also read `.autofeature/coordination.md` if present (for cross-repo runs) — siblings, branch names, ship order.

**Read the counts back.** If the checkpoint has a `## Limits` block, read it and carry on from those numbers (fix attempts, review rounds, simplify rounds, fix rounds, agents started, last failure). Do not restart them at zero and do not trust any count remembered from before the resume or summary. A limit already reached stays reached: report it and wait (`orchestrator/run-limits.md` sections 3 and 4). This holds in AUTOMATED mode too.

---

## Step 0.5: Trello Card Detection (if URL present)

**Scan the feature request for a Trello card URL:**

Look for `trello.com/c/` anywhere in the ARGUMENTS string.

**If found:**

Read and follow `${CLAUDE_PLUGIN_ROOT}/orchestrator/trello-scope.md`. That file handles:
- MCP availability check (graceful fallback if not connected)
- Fetching card name, description, labels, checklists via `mcp__trello__*` tools
- Generating a technical scope analysis
- Showing a checkpoint preview with 4 options (post + use card / post + use prompt / skip post + use card / skip entirely)
- Posting the scope comment to the Trello card (if approved)

On return, `FEATURE_REQUEST` is set to either the card content or the original prompt depending on the user's choice. Use `FEATURE_REQUEST` as the canonical input for all downstream steps (Step 1 mode detection, Step 2 interrogation, Step 3 scope gate).

If `trello-scope.md` set `TRELLO_SCOPE_TIER`, skip the scope gate classification in Step 3 and use that value directly.

**If not found:** Skip this step entirely. `FEATURE_REQUEST` = original ARGUMENTS.

---

## Step 0.75: Intent Triage

Not every request is a build. "Have a look into the iOS app and see how the styles are" wants a
report, from a SwiftUI specialist, on Sonnet — not a Feature Brief and a branch.

Read and follow `${CLAUDE_PLUGIN_ROOT}/orchestrator/task-router.md` with `FEATURE_REQUEST`. It classifies
the intent, resolves the target repo, picks the route and model, and emits a Route Card.

- **Route is the `/autofeature` pipeline** (`build`/`fix` with no more specific command) → continue to
  Step 1 with `FEATURE_REQUEST` unchanged. Carry the resolved `TARGET_REPO` into Step 2.
- **Any other route** → dispatch it as the router says and **stop this pipeline**. No mode question,
  no brief, no branch, no pipeline tasks.

Skip this step (straight to Step 1) when resuming a checkpoint, when Step 0.5 loaded a Trello card, or
when the request starts with `build:` or `fix:` — the user has already said it is a build. A mode
keyword alone doesn't skip triage: a clear build passes through it without a question anyway.

---

## Step 1: Parse Input and Select Mode

Feature request = everything after `/autofeature` in the user's message.

**Detect mode from prompt:**
- Contains "auto" or "automated" → **AUTOMATED**
- Contains "checkpoint" or "step by step" or "pause" → **CHECKPOINT**
- Neither → ask:

> Which mode?
>
> **A) Automated** — run straight through, make all decisions using best judgment, produce a PR. You review at the end.
>
> **B) Checkpoint** — pause for approval after: scope gate, feature spec, implementation plan, implementation, before shipping.

**In AUTOMATED mode**, apply these 6 decision principles for all choices:
1. Choose completeness — cover more edge cases, not fewer
2. Boil lakes — fix everything in blast radius of the change
3. Pragmatic — pick the cleaner option; don't deliberate
4. DRY — reuse what exists
5. Explicit over clever — readable code beats smart code
6. Bias toward action — ship, don't debate

Only interrupt for a **User Challenge**: when implementation would need to fundamentally contradict the stated feature request.

**Model tier:** scan the request for a `model:` override (`economy|balanced|quality|fable` or `opus|sonnet`; `haiku` → `sonnet`); absent → BALANCED. Only the request's own text can select `fable`. Until the Model Plan exists (Step 3b), spawns use base tiers from `${CLAUDE_PLUGIN_ROOT}/orchestrator/model-tiers.md` (or the forced tier); after it, every spawn takes its `model:` from the plan.

**Create pipeline tasks via TaskCreate (optional):**

The task list is a progress display only. Use it when a task-list tool (TaskCreate / TodoWrite) is
available in this session. If neither exists, skip this whole block and carry on: nothing later in the
pipeline depends on it, and "mark Task N completed" lines elsewhere mean nothing when there is no list.

```
Task 1: Feature Interrogation        → "Interrogating feature requirements"
Task 2: Scope Classification         → "Classifying feature scope"
Task 3: Cross-Repo Detection         → "Detecting sibling repos"
Task 4: Product Review (pre-build)   → "Reviewing product fit — gaps & flows"
Task 5: Technical Planning           → "Planning implementation"
Task 6: Create Feature Branch(es)    → "Creating feature branch(es)"
Task 7: Implementation (parallel)    → "Implementing feature"
Task 8: Verification Gate            → "Running test suite"
Task 9: Pre-Ship Review              → "Running pre-ship review"
Task 10: Ship                        → "Shipping — commits, push, PR(s)"
```

Set up `addBlockedBy` dependencies so each task blocks on the previous one.

> Task 4 (Product Review) is **skipped for `micro` tier** and when the feature request carries a
> `[skip-product-review]` marker — mark it completed immediately in those cases (see Step 4.5).

---

## Step 2: Feature Interrogation

Read and follow `${CLAUDE_PLUGIN_ROOT}/adapted/feature-interrogation.md`.

**Goal:** Produce a Feature Brief at `.autofeature/designs/[slug]-[date].md`.

**Slug:** Convert feature request to kebab-case, max 5 words.
Example: "add user profile photo upload" → `user-profile-photo-upload`

### 2a. Context gathering: the script first, then one Explore agent

Run the detection script. It is one call and costs no agent:

```bash
af-detect
```

It prints the stack under this pipeline's names, the run-once test command, the end-to-end
tool, the base branch and why, the sibling repos with their branch and whether they have
uncommitted changes, and whether the repo has a `.autofeature/patterns.md`. Copy its output into
the Feature Brief under `## Context`.

Then, for what a script cannot know, spawn Explore. Don't grep and glob in main context:

```
Agent({
  run_in_background: false,
  description: "Autofeature context scan",
  subagent_type: "Explore",
  model: "sonnet",            // build-context — orchestrator/model-tiers.md
  prompt: "Gather context for autofeature run.

  Feature request: [verbatim user request]
  Repo: [pwd]
  Already known (do not look these up again): [the af-detect output]

  Find and return file paths (no excerpts unless load-bearing):
  1. Project conventions: .autofeature/patterns.md FIRST when it exists (the repo's coding
     canon), then CLAUDE.md, README, lint config, formatter config, tsconfig
  2. Existing test directories and the test files nearest the code this feature touches
  3. Existing code that might already partially solve this feature — grep terms from the feature request
  4. The auth pattern used in the repo (middleware name, where it's applied)
  5. The data model file(s) for affected entities
  6. The API client / data-fetching layer used by frontends in this repo

  Return as a structured list with one-line role per file. Under 800 words."
})
```

Add the result to the Feature Brief under `## Context` and use it for downstream steps. The
orchestrator does not need to redo any of this.

### 2b. Stack detection (record in brief)

From the `af-detect` output, record:
- `STACK = NODE_BACKEND | REACT | REACT_NATIVE | SWIFT_IOS | KOTLIN_ANDROID` (its `pipeline:` line, one or more)
- `HAS_E2E = true | false`, `E2E_TOOL = playwright | cypress | none` (its `e2e:` line)
- `TEST_CMD` (its `test:` line; a command written in the repo's CLAUDE.md beats it)
- `BASE` (its `base:` line; a base named by the request or the repo's notes beats it)
- `PATTERNS_FILE = .autofeature/patterns.md (+ DRAFT|ACTIVE) | none` — the repo coding canon
  maintained by `/autofeature:patterns`. When set, it is passed to every specialist below and
  checked against in Step 9; its Canonical decisions override repo sampling.

### 2c. Interrogation questions

**AUTOMATED:** Answer interrogation questions from the Explore context. State assumptions in Feature Brief.

**CHECKPOINT:** Ask the 6 builder questions interactively. Then:

> Feature Brief:
> [content]
>

Then ask with `AskUserQuestion`: **Approve** (go on to scope classification), **Revise** (the user says what to change, then the brief is shown again) or **Abort**.

---

## Step 3: Scope Gate

Read and follow `${CLAUDE_PLUGIN_ROOT}/orchestrator/scope-gate.md`.

Classify into: `micro | single-layer | cross-stack | cross-repo`. Append the `## Scope` section to the Feature Brief.

**CHECKPOINT** mode: show the classification before proceeding (per scope-gate.md).

The scope tier determines:
- Which specialist agents are spawned in Step 6
- Whether `api-contract-broker` runs
- Whether `mongo-data-modeler` runs
- Whether `simplify` skill runs in Step 8

### 3b. Model Plan

Read the **Escalation rules** in `${CLAUDE_PLUGIN_ROOT}/orchestrator/model-tiers.md`. Evaluate E1–E3
against the brief (`## Context`, `## Scope`, feature request) under the run's profile, and append the
`## Model Plan` section to the Feature Brief in the format that file specifies — one row per task this
run will spawn, each with its model and the rule (or `base`) that set it. E4 is evaluated later (after
Step 4.5 and Step 5a) and updates the plan in place.

`micro` scope: write `**Model Plan:** all sonnet (micro — no fan-out)` and move on.

**CHECKPOINT** mode: show the plan with the scope classification in one prompt; the user may change
any row before proceeding.

On resume, reuse the plan already in the brief.

---

## Step 4: Cross-Repo Detection

If scope tier ∈ {`cross-repo`} OR the feature description mentions multiple surfaces:

Read and follow `${CLAUDE_PLUGIN_ROOT}/orchestrator/cross-repo-detect.md`.

If siblings are found and selected:
- Write `.autofeature/coordination.md` listing siblings, branch name, ship order
- All subsequent file paths in the run are relative to a "current target repo" that the orchestrator iterates over

For non-cross-repo tiers: skip this step.

---

## Step 4.5: Product Review (Pre-Build)

A CEO / PM / flow-walker pass over the **product** before any code is written: does this feature, in
the context of what already exists, make product sense — and does it leave gaps or broken flows?
Runs the multi-agent product-review **Workflow**; its findings feed the plan.

**Skip this step entirely if:**
- Scope tier is `micro` (a one-file change doesn't warrant a product panel), **or**
- `FEATURE_REQUEST` contains the `[skip-product-review]` marker (this run is itself a fix the
  product review generated, or an SEO/narrow fix that opted out — prevents recursion).

Mark Task 4 completed and proceed to Step 5 in those cases.

**Otherwise:**

Follow `${CLAUDE_PLUGIN_ROOT}/adapted/feature-product-review.md` in **`feature` mode**. Call the
shipped script by path. Pass `args` as a JSON object, not a string:

```
Workflow({
  scriptPath: "${CLAUDE_PLUGIN_ROOT}/workflow-scripts/product-review.js",
  args: {
    repo:         "[pwd]",
    mode:         "feature",
    featureBrief: ".autofeature/designs/[slug]-[date].md",
    notes:        "[FEATURE_REQUEST]",
    siteUrl:      "[SITE_URL if a deployed site is known, else '']"
  }
})
```

The workflow maps the existing product + the proposed feature, fans out the three lenses, verifies
high-severity gap/flow claims against the real code, and returns a synthesis plus a finished `report`. Append `report` to the
Feature Brief under `## Product Review` (summary, prioritized findings, recommended next features) —
the planner in Step 5 reads this section.

### Mode handling

**AUTOMATED:** Fold 🔴/🟡 **in-scope** gaps into the work (Step 5's plan picks them up from the
brief). Surface a **User Challenge** (emergency stop) *only* when a finding means the feature **as
requested** would ship a broken core flow or a half-capability — i.e. building it as-asked
contradicts the user's actual goal. Otherwise proceed; never silently expand scope beyond closing
in-scope gaps.

**CHECKPOINT:**
> Product review (pre-build) found [C critical, H high] gaps/flow issues for this feature:
>
> [summary + top findings]
>

Then ask with `AskUserQuestion`: **Proceed as planned** (log the rest as fast-follows), **Expand scope** (close the 🔴/🟡 in-scope gaps before building), **Revise the request** (the user says what to change) or **Abort**.

**Model Plan:** if a 🔴 broken-flow finding was folded into scope, rule **E4** fires — set the
architects' `design` rows in the `## Model Plan` to `opus` (reason: `E4 — [finding]`).

---

## Step 5: Technical Planning

### 5a. Delegate the plan to the planner agent

```
Agent({
  run_in_background: false,
  description: "Autofeature technical plan",
  subagent_type: "autofeature:planner",
  model: "[Model Plan: Plan]", // opus if E1/E2/E3 fired, else sonnet; fable only under `model: fable` — orchestrator/model-tiers.md
  effort: "high",              // ONLY when the Model Plan raised the Plan row; otherwise leave it out
  prompt: "Feature brief: .autofeature/designs/[slug]-[date].md
  Repo: [repo path]            (one line per repo for cross-repo work)
  Mode: [automated | checkpoint]
  Write the plan into the brief and return your summary of 300 words or less."
})
```

The planner follows `adapted/feature-plan.md`, **writes `## Implementation Plan` into the Feature
Brief itself** and replies with a short summary. Do not ask it for the plan as text and do not
copy the plan into this conversation: read a part of the brief only when a later step needs it.
The planner cannot ask the user anything, so its reply lists the open questions. Put them to the
user in CHECKPOINT mode with AskUserQuestion, one per call. In AUTOMATED mode take each recommended
answer, raise only a User Challenge to the user, and add any answer that differs from the planner's
recommendation to the brief under the plan's `### Assumptions` (a few lines, not the plan again).

**Model Plan:** if the summary reports a User Challenge that was resolved by changing the approach,
rule **E4** fires — set the architects' `design` rows to `opus` before 5b.

### 5b. Parallel stack-specialist designs (skip for `micro` tier)

After the planner returns, fan out the architects in parallel based on STACK and scope tier, all
in one message and in the foreground:

Spawn each applicable architect **by name**. The agent already holds its own instructions, so the
prompt carries only the job:

```
Agent({
  run_in_background: false,
  description: "[Backend | Web | Mobile | iOS | Android] design",
  subagent_type: "autofeature:<agent-name>",   // e.g. autofeature:express-mongo-architect
  model: "[Model Plan: <agent-name> (design)]", // opus where E2/E4 fired (E3 for mongo-data-modeler), else sonnet
  effort: "high",                               // ONLY on a row the Model Plan raised; otherwise leave it out
  prompt: "Mode: design
  Feature brief: .autofeature/designs/[slug]-[date].md
  Repo: [repo path]
  api-contract-broker active: [yes | no]
  Patterns file: [path] ([status]) — its Canonical/Banned decisions override repo sampling; delegate to its canonical-helper registry; where silent, match the repo.   (only when PATTERNS_FILE is set)
  Append your plan section to the Feature Brief and return a summary of 300 words or less."
})
```

**Keep each agent's id** against its row in the Model Plan (add an `Agent` column). Step 7 continues
the same agent, so it keeps its scan of the repo.

**Send all applicable Agent calls in a SINGLE message for true parallelism.**

| STACK | Tier | Agents spawned |
|-------|------|----------------|
| NODE_BACKEND only | single-layer | express-mongo-architect (+ mongo-data-modeler if schema work) |
| REACT only | single-layer | react-architect |
| REACT_NATIVE only | single-layer | react-native-architect |
| SWIFT_IOS only | single-layer | swift-architect |
| KOTLIN_ANDROID only | single-layer | kotlin-compose-architect |
| NODE_BACKEND + (REACT or REACT_NATIVE) | cross-stack | both architects + mongo-data-modeler if schema |
| NODE_BACKEND + (SWIFT_IOS or KOTLIN_ANDROID) | cross-stack | both architects + mongo-data-modeler if schema |
| Cross-repo | cross-repo | every applicable architect (one per repo, including swift-architect and kotlin-compose-architect) + mongo-data-modeler |

Each architect appends its plan section to the Feature Brief.

### 5c. Contract reconciliation (cross-stack and cross-repo only)

For `cross-stack` (single repo): orchestrator reads each architect's section, identifies request/response shape mismatches, resolves inline.

For `cross-repo`: spawn `api-contract-broker`:

```
Agent({
  run_in_background: false,
  description: "API contract reconciliation",
  subagent_type: "autofeature:api-contract-broker",
  model: "[Model Plan: api-contract-broker]", // opus when E1 (cross-repo) fired — orchestrator/model-tiers.md
  prompt: "Job: Reconcile contracts across the architects' plans in .autofeature/designs/[slug]-[date].md.
  Repos involved: [list from coordination.md]
  Return a Contract Distribution block per repo."
})
```

The broker output is added to the Feature Brief and used to brief the implementers in Step 7.

### 5d. Mode handling

**AUTOMATED:** Apply 6 decision principles. Only surface User Challenges.

**CHECKPOINT:**
> Implementation Plan + Specialist Designs:
> [summary of architect outputs]
>

Then ask with `AskUserQuestion`: **Approve** (go on to branch creation and implementation), **Revise** (the user says what to change) or **Abort**.

---

## Step 6: Create Feature Branch(es)

For the primary repo:

```bash
BASE=<base branch>   # written out: the `base:` line of `af-detect --online` (feature-ship.md, "Base branch")
git fetch origin $BASE
git checkout $BASE
git pull origin $BASE
BRANCH="feature/[slug]"
git checkout -b "$BRANCH"
echo "Branch created: $BRANCH"
```

For cross-repo coordination, repeat in each sibling repo listed in `.autofeature/coordination.md`. Skip dirty siblings (already filtered in Step 4) — surface them again if any are dirty:

> Sibling [name] is dirty. Skipping — handle separately. Continuing with: [remaining list]

---

## Step 7: Implementation

### 7a. Pre-implementation: frontend-design skill (when applicable)

If the plan creates new UI components/pages AND the `frontend-design` skill is available AND scope tier ≠ `micro`:

```
Skill({
  skill: "frontend-design:frontend-design",
  args: "Generate the [component(s) named in plan] for [feature description].
  Style system: [tailwind | styled-components | css-modules | StyleSheet — match repo].
  Save to: [target paths from plan]."
})
```

Skip for: data-display tweaks, admin-only screens, single-component edits.

### 7b. Specialist implementers (parallel where possible)

**Continue, don't respawn.** Each architect that produced a design in Step 5b already holds its scan
of the repo. Where its `implement` row in the Model Plan names the **same model** its design ran on,
continue that agent. Send all of them in a single message for parallelism:

```
SendMessage({
  to: "[agent id kept in Step 5b]",
  summary: "Implement the approved design",
  message: "Mode: implement
  Branch: [branch]
  The design in the Feature Brief is approved[, with these changes: ...].
  Contract Distribution for this repo: [from the broker, cross-repo only]
  Follow ${CLAUDE_PLUGIN_ROOT}/orchestrator/run-limits.md for test, build and server commands."
})
```

Spawn a **new** agent by name instead when the model changes (the design ran on Opus under a rule and
implementation is Sonnet), when there was no design step for that layer, when the run was resumed
in a new session, or when your environment says the session is on a Fable model and the request did
not say `model: fable` (a continued agent answers through a finished notice, which would move this
main loop onto Fable):

```
Agent({
  run_in_background: false,
  description: "[Backend | Web | Mobile | iOS | Android] impl",
  subagent_type: "autofeature:<agent-name>",
  model: "sonnet",   // base; raised only via failure escalation — orchestrator/model-tiers.md
  prompt: "Mode: implement
  Feature brief: .autofeature/designs/[slug]-[date].md   (your design section is in it)
  Repo: [repo path]
  Branch: [branch]
  Patterns file: [path] ([status])   (only when PATTERNS_FILE is set)
  Follow ${CLAUDE_PLUGIN_ROOT}/orchestrator/run-limits.md for test, build and server commands."
})
```

An agent that comes back empty has hit its turn limit. Message it once ("Stop working. Report what
you have done, what is left and what blocked you.") and treat the answer as a failed attempt on the
ladder in `orchestrator/model-tiers.md`. Do not tell it to carry on.

Each implementer works test-first where the repo has tests: write the failing test, run it and see it
fail for the right reason (RED), write the least code that passes, run it and see it pass (GREEN),
then clean up (REFACTOR). The unit test plan in the brief (from `feature-plan.md` Step 3) says which
tests to write.

For `micro` scope: orchestrator implements directly in main context — no fan-out (still honoring `PATTERNS_FILE` when set).

### 7c. E2E test writing (Playwright — React/web only)

If STACK includes REACT and HAS_E2E=true (or user opted into installing Playwright):

The react-architect writes a Playwright test for the golden path as part of its `implement` mode.

For React Native, skip — manual platform testing is the verification.

### 7d. Save checkpoint after implementation

```bash
mkdir -p .autofeature/checkpoints
cat > .autofeature/checkpoints/$(date +%Y%m%d-%H%M%S)-impl.md << 'EOF'
---
status: post-implementation
branch: BRANCH_NAME
next_step: verify
scope: [tier]
---

## Working on: [feature name]

### Implemented (per architect)
- Backend: [files from express-mongo-architect summary]
- Web:     [files from react-architect summary]
- Mobile:  [files from react-native-architect summary]

### Open contract questions
[from architect summaries]

### Remaining
1. Full test suite run (test-runner)
2. Pre-ship review (parallel + security-review + simplify)
3. Ship

## Limits
- fix_attempts: 0 of 3 (none yet)
- last_failure: none (same as previous attempt: no)
- failed_hypotheses: 0 of 3
- review_rounds: 0 of 2
- simplify_rounds: 0 of 1
- fix_rounds_this_run: 0 of 6
- agents_started: [count so far] of 40
EOF
```

If an earlier checkpoint for this run already has a `## Limits` block (Step 7 is being run again
after a resume), copy its numbers into the new file instead of the zeros above. The counts only
ever go up within a run.

The `## Limits` block is the on-disk record of the cycle counts. Its format and the caps are defined in
`${CLAUDE_PLUGIN_ROOT}/orchestrator/run-limits.md` section 3. Steps 8d and 9c update it BEFORE each
attempt (edit the lines in place; do not start a new file). Count every agent spawned (including
fan-outs) into `agents_started` as it is started. If this run has no checkpoint file yet when a count
is first needed, create one with this block.

**CHECKPOINT:**
> Implementation complete:
>
> [per-architect summary]
>

Then ask with `AskUserQuestion`: **Proceed to verification** or **Revise** (the user says what to change).

---

## Step 8: Verification Gate

**The Iron Law: no completion claim without fresh evidence.**

### 8a. Unit + integration tests via test-runner agent

```
Agent({
  run_in_background: false,
  description: "Run unit/integration suite",
  subagent_type: "autofeature:test-runner",
  model: "sonnet",            // mechanical — orchestrator/model-tiers.md
  prompt: "Job: Run the unit and integration test suite for repo at [pwd].
  Mode: unit (auto-detect command).
  Follow ${CLAUDE_PLUGIN_ROOT}/orchestrator/run-limits.md for time limits, waits and retries.
  Return a structured summary."
})
```

The test-runner returns a <2KB summary. The orchestrator NEVER ingests full test logs.

### 8b. Playwright E2E (if HAS_E2E=true)

```
Agent({
  run_in_background: false,
  description: "Run Playwright suite",
  subagent_type: "autofeature:test-runner",
  model: "sonnet",            // mechanical — orchestrator/model-tiers.md
  prompt: "Job: Run the Playwright E2E suite for repo at [pwd].
  Mode: e2e.
  Follow ${CLAUDE_PLUGIN_ROOT}/orchestrator/run-limits.md for time limits, waits and retries.
  Return a structured summary."
})
```

### 8c. Cross-repo: run test-runner per repo

For coordinated runs, run unit tests in EACH repo. Track results in `.autofeature/coordination.md`. Do NOT proceed to ship if any repo fails.

### 8d. Failure handling

If tests fail: invoke `${CLAUDE_PLUGIN_ROOT}/adapted/feature-investigate.md` before attempting a fix. Iron Law: no fix without root cause. Write a regression test that fails without the fix and passes with it. Re-run test-runner after fixing.

**Limits (these hold in AUTOMATED mode too).** The caps, the same-failure-twice rule, the
blocked-is-not-retried rule and the no-weakening-a-test rule are in
`${CLAUDE_PLUGIN_ROOT}/orchestrator/run-limits.md` sections 3 and 4. Do not copy them from memory and do
not count from memory: a long conversation gets summarised or resumed and the count is lost. The counts
live in the `## Limits` block of the checkpoint file written in Step 7d.

Before EVERY fix attempt, in this order:
1. Read the `## Limits` block from the latest `.autofeature/checkpoints/*-impl.md`.
2. If the cap for this cycle is already reached, or the new failure is the same test with the same
   message as `last_failure` and nothing about the attempt is different, stop (run-limits section 4):
   write state to the checkpoint, report what was tried and the last log lines, and wait for the user.
3. If the failure cannot be fixed by a code change (a host, secret, service or device this machine
   does not have), mark it BLOCKED in the checkpoint and report it. Do not retry it.
4. Write the new count, `last_failure`, and one line on what is different this time into the
   checkpoint. Only then start the attempt.

Never skip, delete or loosen a test that existed before this run to get to green, unless changing that
test was the request.

**Failure escalation:** when a fix is handed back to a specialist, follow the retry ladder in
`orchestrator/model-tiers.md` (it matches run-limits section 3). 1st retry: **continue the same
agent** with `SendMessage` and the failure evidence, so it keeps what it knows (on a Fable session
that did not ask for Fable, a new agent on the same model in its place). 2nd retry: a **new**
`autofeature:<agent>` spawn on `opus` with `effort: "high"` and both failures. Then Emergency Stop:
ask with `AskUserQuestion`, where "Try once on Fable" may be one of the options. Append
each escalation to the Model Plan's **Escalations during run**. Any brief that hands a fix to an agent
that will run tests includes the line "follow `${CLAUDE_PLUGIN_ROOT}/orchestrator/run-limits.md`".

**CHECKPOINT:**
> Verification:
>
> Unit:  [test-runner summary]
> E2E:   [test-runner summary or "n/a"]
>

Then ask with `AskUserQuestion`: **Proceed to review**, **Add more tests** (for [scenario]) or **Stop here** (the user reviews by hand).

---

## Step 9: Pre-Ship Review

Read `${CLAUDE_PLUGIN_ROOT}/adapted/feature-review.md`.

### 9a. Parallel review fan-out

Spawn these as simultaneous agents in a SINGLE message (each at **`model: "sonnet"`**, except the critical pass, which takes its Model Plan row — `opus` when E2 fired):

1. **Critical pass** — security, race conditions, SQL/NoSQL injection, unhandled enums, mass-assignment
2. **Informational pass** — type safety, async issues, completeness gaps
3. **Testing pass** — missing negative paths, edge cases, test isolation

If frontend files changed, also launch:
4. **Design pass** — reads `feature-design-check.md`, reviews changed UI files

If API/CLI/SDK/docs changed, also launch:
5. **DX pass** — reads `feature-devex-check.md`, reviews changed interface files

Each agent reads `feature-review-checklist.md` + the changed files, returns structured findings (CRITICAL / INFO / TESTING) with `file:line` references. Each brief also says: follow `${CLAUDE_PLUGIN_ROOT}/orchestrator/run-limits.md` (the review agents read code, but the Testing pass may run tests).

### 9b. security-review skill

While the parallel agents run, invoke `security-review` if the feature touches ANY of:
- Auth, sessions, tokens, refresh flow
- File uploads
- User-supplied content rendered as HTML/markdown
- DB queries built from request input
- CORS/CSP/security headers
- Secret/env var loading
- External data deserialization

```
Skill({ skill: "security-review", args: "" })
```

Add findings to the same triage queue.

### 9b2. Patterns conformance check

If `PATTERNS_FILE` is set, also run the diff conformance check while the parallel agents run:

```
Skill({ skill: "autofeature:patterns", args: "check" })
```

Findings join the same triage queue (canon with `status: DRAFT` → triage as INFO/advisory). If the
skill isn't available, spawn the check agent inline per the "Check procedure" in
`${CLAUDE_PLUGIN_ROOT}/adapted/feature-patterns-audit.md` (`model: "sonnet"`). No `PATTERNS_FILE` →
skip silently.

### 9c. Fix-First triage

Collect all findings:
- **AUTO-FIX** — mechanical issues (typos, missing await, wrong type, missing null check, unused import)
- **ASK** — judgment calls (architecture, naming, abstraction)

Apply auto-fixes immediately. Batch ASK items into a single AskUserQuestion call (CHECKPOINT) or apply 6 decision principles (AUTOMATED).

After fixes: re-run test-runner.

**Review rounds are capped** (`${CLAUDE_PLUGIN_ROOT}/orchestrator/run-limits.md` section 3: review, fix,
re-test is 2 rounds; the whole run has 6 fix rounds). Before starting each round, read `## Limits` from
the checkpoint, and write `review_rounds` and `fix_rounds_this_run` increased by one BEFORE applying
the fixes. Failures from the re-test follow the Step 8d rules (same failure twice means stop, blocked
is not retried, no weakening a test). When the cap is reached, list the findings still open, write the
state to the checkpoint and stop. This holds in AUTOMATED mode too.

### 9d. simplify skill (skip for `micro` tier)

Simplify runs once (`simplify_rounds` is 0 of 1). Write `simplify_rounds: 1 of 1` to the checkpoint
before invoking it.

```
Skill({ skill: "simplify", args: "" })
```

If simplify makes changes, run test-runner once more. If that run fails, do not start another
simplify round: report it and stop (run-limits section 4).

---

## Step 10: Ship

Read `${CLAUDE_PLUGIN_ROOT}/adapted/feature-ship.md`.

### 10a. Single repo

1. Pre-flight (branch check, diff summary)
2. Merge base branch (resolve any conflicts → emergency stop if not auto-resolvable)
3. Final test-runner run — paste summary, do not claim passing without evidence
4. Patterns write-back — if this run made a convention decision `PATTERNS_FILE` doesn't cover
   (created a new canonical helper, standardized a new response case, introduced the first
   dependency of a kind), append the dated Decisions-log line + section entry per the
   "Write-back protocol" in `feature-patterns-audit.md`. **Additions only** — changing an
   existing Canonical entry is flagged `⚖` in the PR body instead, never edited
5. Bisectable commits (one logical change per commit)
6. Push
7. Create PR via `gh pr create`

### 10b. Cross-repo coordinated ship

Order matters because frontends depend on the API:

```
1. Ship API repo first
2. Check the API pull request for checks, and wait for them only if it has any (see below)
3. Ship CMS / website (any backend-adjacent web)
4. Ship mobile / desktop last
```

**Pull request checks.** Many repos have none, so first look:

```bash
PR=[API pull request number or URL]
gh pr checks "$PR" 2>&1 | head -20
```

- **No checks reported** (the output says there are no checks): say "no pull request checks on [repo]" in the run notes and go straight to step 3. Do not wait.
- **Checks exist:** wait for them with `af-wait` and the pull-request-check deadline in `orchestrator/run-limits.md` section 2 (15 minutes). That is longer than a shell call may run in the foreground, so run this call with `run_in_background: true` and act when its finished notice arrives. Do not poll it. Set the variable again inside the same Bash call, since a variable from an earlier call is gone.

```bash
PR=[API pull request number or URL]
af-wait cmd --deadline 900 --every 10 -- sh -c "! gh pr checks '$PR' 2>&1 | grep -qiE 'pending|queued|in_progress'"
gh pr checks "$PR" 2>&1 | head -30
```

  All passing: continue to step 3. Any failing, or `DEADLINE PASSED`: stop, report the last 30 lines, and do not ship the other repos. This holds in AUTOMATED mode too (run-limits section 4).

Update `.autofeature/coordination.md` per repo as each ships.

### 10c. PR body template

```markdown
## Summary
[1-3 bullet points of what was built]

## Architecture
[brief, if non-obvious — link to Feature Brief]

## Test results
- Unit: [counts from test-runner]
- E2E:  [counts or "n/a"]

## Review
- Auto-fixed: N findings
- Approved by user: M findings
- Skipped (with reason): K findings
- Security review: [skill summary or "n/a"]
- Patterns check: [CONFORMS / N findings triaged / "n/a" — no patterns.md]
- Simplify pass: [N improvements or "n/a"]

## Cross-repo
[for coordinated runs — link to sibling PRs]

## Manual test steps
1. [...]
```

Output the PR URL(s).

---

## Step 10.5: Emit Test Manifest

Document exactly what this run built, so it can be acceptance-tested later (by `/autofeature:test`, or
by hand). This is part of the ship phase — **no separate pipeline Task** (folded under Task 10, so it
does not collide with `fullrun.md`'s added Task 11 / Deploy).

**Skip only for `micro` tier** — unless the micro change is user-facing, in which case still emit a
short manifest.

Read `${CLAUDE_PLUGIN_ROOT}/adapted/feature-test-manifest.md` and write
`.autofeature/tests/[slug]-[date].md` from material **already gathered in this run** — do not start a
fresh investigation:

- Feature name, slug, scope tier, platforms (STACK), branch, PR URL → from the Feature Brief + Step 10.
- **Surfaces built** (web routes / API endpoints / mobile screens) → from
  `git diff --stat origin/[base]...HEAD` and the architect `## *Plan*` sections of the brief.
- **Acceptance flows (AF-N)** → expand the brief's golden path + the plan's **shadow paths / error
  map** (nil / empty / invalid / unauthorized) into full flows with preconditions + expected results.
  The PR "Manual test steps" are the seed — make each a complete, observable flow.
- **Setup** + **Out of scope** → from the brief's auth/seed/feature-flag needs and anything the plan
  deferred to fast-follow / cut.

For cross-repo runs, emit one manifest per repo touched (or one manifest with a Surfaces block per
repo), matching the split in `.autofeature/coordination.md`.

Then link it from the PR body — add to the "Manual test steps" section:
> Test Manifest: `.autofeature/tests/[slug]-[date].md` — run `/autofeature:test` to drive these flows.

---

## Step 11: Cleanup Checkpoint

```bash
cat >> .autofeature/checkpoints/$(ls -t .autofeature/checkpoints/ | head -1) << 'EOF'

### Completed
PR(s): [URLs]
Status: SHIPPED
EOF
```

---

## Final Output

```
=== AutoFeature Complete ===
Feature:  [feature name]
Scope:    [micro | single-layer | cross-stack | cross-repo]
Branch:   feature/[slug]
PR(s):    [URL list]

Specialists used:
  - express-mongo-architect: [yes/no]
  - react-architect:         [yes/no]
  - react-native-architect:  [yes/no]
  - swift-architect:         [yes/no]
  - kotlin-compose-architect: [yes/no]
  - mongo-data-modeler:      [yes/no]
  - api-contract-broker:     [yes/no]
  - test-runner:             [yes — N runs]

Files: N created, M modified
Tests: K written, suite all passing
Review: N auto-fixed, M approved, K skipped
Security review: [N issues / "n/a"]
Patterns: [conforms / N findings / N write-backs / "n/a"]
Simplify: [N improvements / "n/a"]

Feature Brief:  .autofeature/designs/[slug]-[date].md
Test Manifest:  .autofeature/tests/[slug]-[date].md   (run /autofeature:test to drive it — skipped for micro)
```

---

## Emergency Stops (always, regardless of mode)

Use AskUserQuestion with clear options:

1. **Merge conflict** that can't be auto-resolved
2. **Tests failing in new code** after one fix attempt (the later caps and the stop rules are in `orchestrator/run-limits.md`; they hold in AUTOMATED mode)
3. **Critical security issue** in review (missing auth, injection vector, etc.)
4. **Ambiguous feature scope** — request could mean two different things
5. **3 hypotheses tested during debugging** — time to escalate (counted in the checkpoint `## Limits` block, not from memory)
6. **User Challenge** — implementation requires contradicting the stated request
7. **Sibling repo dirty** during cross-repo run — ask whether to proceed without it
8. **Architect agent disagreement** unresolvable by api-contract-broker
9. **Product gap challenge (pre-build)** — the Step 4.5 product review finds the feature *as requested* ships a broken core flow or a half-capability; confirm scope before building
10. **Any limit in `orchestrator/run-limits.md` reached** — a cap, a deadline, the same failure twice, or a blocked test

---

## File Reference

This orchestrator reads these at runtime. Edit them to change behavior.

### Methodology (`${CLAUDE_PLUGIN_ROOT}/adapted/`)
| File | Purpose |
|------|---------|
| `feature-interrogation.md` | Feature understanding |
| `feature-product-review.md` | Pre-build CEO/PM/flow-walker product review — gaps & broken flows (Workflow) |
| `feature-plan.md` | Technical planning + error maps + shadow paths |
| `feature-investigate.md` | Debugging when tests fail |
| `feature-review.md` | Pre-ship code review |
| `feature-review-checklist.md` | Review categories |
| `feature-design-check.md` | UI quality check |
| `feature-devex-check.md` | Developer experience check |
| `feature-ship.md` | Commit, push, PR |
| `feature-test-manifest.md` | Test Manifest format — emitted at Step 10.5 to document what was built (consumed by `/autofeature:test`) |
| `feature-patterns-audit.md` | Repo coding canon — census methodology + patterns.md format; the pipeline reads `.autofeature/patterns.md` (Step 2a), passes it to specialists (5b/7b), checks the diff (9b2), writes back at ship (10a) |

### Agents (`${CLAUDE_PLUGIN_ROOT}/agents/`, spawned as `autofeature:<name>`)
| File | Purpose |
|------|---------|
| `express-mongo-architect.md` | Backend (Express + Mongoose) design + impl |
| `react-architect.md` | React web design + impl |
| `react-native-architect.md` | React Native design + impl |
| `swift-architect.md` | Swift / iOS design + impl |
| `kotlin-compose-architect.md` | Kotlin / Jetpack Compose design + impl |
| `mongo-data-modeler.md` | Schema, indexes, queries, migrations |
| `api-contract-broker.md` | Cross-repo contract reconciliation |
| `product-strategist.md` | CEO / PM / flow-walker product reviewer — pre-build gaps & broken flows |
| `test-runner.md` | Test execution + summary |
| `stack-surveyor.md` | Read-only survey of one codebase (used by the task router) |
| `planner.md` | Engineering plan, written into the Feature Brief (Step 5a) |

### Orchestrator helpers (`${CLAUDE_PLUGIN_ROOT}/orchestrator/`)
| File | Purpose |
|------|---------|
| `scope-gate.md` | Classify feature size before fan-out |
| `cross-repo-detect.md` | Find sibling `*-api`/`*-mobile`/etc repos |
| `skill-wiring.md` | When to invoke Plan/Explore/security-review/simplify/frontend-design |
| `trello-scope.md` | Fetch Trello card via MCP, generate technical scope, post comment |
| `model-tiers.md` | Per-task model tier (cost/quality) — what `model:` each spawned agent gets |
| `run-limits.md` | Time limits, waits, retry caps and the `## Limits` checkpoint block — every step that runs tests, builds or servers follows it |

### Source (`${CLAUDE_PLUGIN_ROOT}/source/`)
gstack reference baseline. Do not edit — diff against gstack updates instead.
