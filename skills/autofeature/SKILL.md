---
name: autofeature
description: |
  Build an entire feature end-to-end from a single prompt: interrogate → scope-gate → plan → branch → implement (parallel specialists) → test → review → ship, in automated (fire-and-forget) or checkpoint (pause-and-approve) mode. Use it for a build on Node.js + Express + Mongoose + MongoDB, React, React Native, Swift (iOS) or Kotlin (Android), including paired *-api / *-mobile / *-desktop repos.
argument-hint: "[mode:automated|checkpoint] [model:economy|balanced|quality|fable] <feature description or Trello card URL>"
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
  - ListAgents
  - Workflow
  - Skill
  - TaskCreate
  - TaskUpdate
  - Monitor
  - TaskStop
  - PushNotification
  - mcp__trello__get_card
  - mcp__trello__getCard
  - mcp__trello__get_acceptance_criteria
  - mcp__trello__get_checklist_items
  - mcp__trello__add_comment
  - mcp__trello__addComment
  - mcp__trello__getLists
  - mcp__trello__moveCard
---

# AutoFeature — End-to-End Feature Orchestrator

## Emergency Stops (always, regardless of mode)

Send a `PushNotification` first when it is available (one line: what stopped and in which repo), so
someone away from the screen knows the run is waiting. Then ask with `AskUserQuestion` with clear options:

1. **Merge conflict** that can't be auto-resolved
2. **Tests failing in new code** after one fix attempt (the later caps and the stop rules are in `orchestrator/run-limits.md`; they hold in AUTOMATED mode)
3. **Critical security issue** in review (missing auth, injection vector, etc.)
4. **Ambiguous feature scope** — the request could mean two different features (`decisions.md` section 1), not a narrow and a wide version of one
5. **3 hypotheses tested during debugging** — time to escalate (counted in the checkpoint `## Limits` block, not from memory)
6. **User Challenge** — implementation requires contradicting the stated request
7. **Uncommitted work in the way** — a file the feature has to change has uncommitted edits, here or in a sibling repo (Step 6). Other uncommitted files are left alone and listed
8. **Architect agent disagreement** unresolvable by api-contract-broker
9. **Product gap challenge (pre-build)** — the Step 4.5 product review finds the feature *as requested* ships a broken core flow or a half-capability; confirm scope before building
10. **Any limit in `orchestrator/run-limits.md` reached** — a cap, a deadline, the same failure twice, or a blocked test

---

## Builder Principles (always active)

**Boil the Lake:** The marginal cost of completeness is near-zero with AI. Always choose the complete implementation over the 90% shortcut. Tests, edge cases, error paths — these are lakes, not oceans.

**Search Before Building:** Before designing any solution involving unfamiliar patterns, runtime capabilities, or infrastructure — check if the framework already has a built-in. The cost of checking is near-zero.

**User Sovereignty:** When implementation requires a decision that changes what was asked for, present it, explain why, and ask. Never act unilaterally on that.

**Decide the rest:** `${CLAUDE_PLUGIN_ROOT}/orchestrator/decisions.md` says which questions are always the user's (merging, deploying, spending, deleting, production data) and which the run answers itself and lists as assumptions. Read it before Step 1.

**Seen working, not just passing:** Tests and reading the code show that the code does what its author thought. Only the running app shows that the feature works. Nothing is called done, ready or working until it was driven (Step 8f), and anything that was not is said first in the report.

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

**Fable is used only when the user asks for it**: `model: fable`, plain words such as "use fable", or
`agents-model: fable` in their owner file. `model: fable` puts it on the judgement steps (Plan, raised
design rows, the critical review pass). When the user names the work ("fable for everything that
changes code"), it goes on that work. Being launched from a Fable session is not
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
- `${CLAUDE_PLUGIN_ROOT}/orchestrator/` — scope-gate, cross-repo-detect, skill-wiring, decisions, project-file, ardour-pack (what the Ardour plugin hands over)
- `${CLAUDE_PLUGIN_ROOT}/source/` — gstack reference (do not edit)

If `${CLAUDE_PLUGIN_ROOT}/adapted/` cannot be read, stop with: `AutoFeature methodology files not found. They ship with the plugin, so reinstall it.`

This command's step files are in `${CLAUDE_SKILL_DIR}/steps/`.

---

## Where things stand

Collected as this command loaded, for the folder it was started in. If the target repo is a
different folder, or something has changed since, run `af-context build <folder>` again and trust
that instead.

```!
af-context build 2>/dev/null || echo "(af-context did not run. Collect these facts in the first step.)"
```

---

**The owner file and the project file,** when they are shown above, are standing instructions: follow
them without being told again, in the order `${CLAUDE_PLUGIN_ROOT}/orchestrator/project-file.md` gives.
Agents do not see them, so every brief carries the lines that bear on its job under `Owner's rules:`.

---

## Settings

Set per user with `/plugin configure autofeature`. A value that still shows as a `${user_config...}`
placeholder has not been set: use the fallback beside it. Refer to these by name in the steps and
never paste a placeholder into a shell command.

| Setting | Value | Fallback when unset |
|---------|-------|---------------------|
| Default mode | `${user_config.default_mode}` | the owner file's `mode:`, else ask, as Step 1 says |
| Repos folder | `${user_config.repos_folder}` | the folder that holds the current repo, then `~/dev` |
| Ardour workspace | `${user_config.ardour_workspace}` | ask once, when a request names an Ardour handoff that can't be found |

---

## Pipeline

```
resume? → [trello?] → [ardour handoff?] → triage (non-build → routed elsewhere) → interrogate → scope-gate → product-review (pre-build) → plan → branch → cross-repo-coord →
  implement (parallel specialists) → verify (tests, then drive the real app) → review (parallel + skills) →
  ship (pull request) → test-manifest → release (one question: merge, deploy, upload, card)
```

---

## Steps

Read a step's file when that step starts, not before, and follow it to its end before opening the
next. After the conversation has been summarised, re-read the file for the step you are on before
doing anything else.

**`--steps`.** If the arguments are exactly `--steps`, print the table below and stop. Read nothing
else and run nothing.

| Step | What it does | File |
|------|--------------|------|
| 0 | Resume or start | (this file) |
| 0.5 | Trello card detection (if URL present). Posts a comment to the card if approved. | `steps/00-5-trello.md` |
| 0.6 | Ardour handoff detection (if the request names one). Loads the pack as the Feature Brief and Flow Map. Of a draft, only the settled part is built. **Checkpoint** (draft pack). | `steps/00-6-ardour.md` |
| 0.75 | Intent triage. A non-build request is routed elsewhere and this pipeline stops. | `steps/00-75-triage.md` |
| 1 | Parse input and select mode | `steps/01-mode.md` |
| 2 | Feature interrogation. **Checkpoint** (brief approval). | `steps/02-interrogation.md` |
| 3 | Scope gate and Model Plan. **Checkpoint.** | `steps/03-scope-gate.md` |
| 4 | Cross-repo detection | `steps/04-cross-repo.md` |
| 4.5 | Product review (pre-build). **Checkpoint.** | `steps/04-5-product-review.md` |
| 5 | Technical planning. **Checkpoint** (plan approval). | `steps/05-planning.md` |
| 6 | Create the working copy and feature branch(es) beside the repo. The user's checkout is not touched. | `steps/06-branches.md` |
| 7 | Implementation, and the `## Limits` checkpoint block that Steps 7 to 9 count in. **Checkpoint.** | `steps/07-implementation.md` |
| 8 | Verification gate (the Iron Law): the tests, then the real app driven as each kind of user until a round is clean. **Checkpoint.** | `steps/08-verification.md` |
| 9 | Pre-ship review | `steps/09-review.md` |
| 10 | Ship. **Pushes and opens pull requests.** | `steps/10-ship.md` |
| 10.5 | Emit test manifest | `steps/10-5-test-manifest.md` |
| 10.7 | Release. **Asks once, in every mode, then merges, deploys and uploads what the yes covered.** | `steps/10-7-release.md` |
| 11 | Cleanup checkpoint | `steps/11-cleanup.md` |

The files this pipeline reads at runtime (methodology, agents, orchestrator helpers) are listed in
`reference/files.md`.

---

## Step 0: Resume or Start

If the arguments begin with `triaged:`, the router (`/autofeature:do`) has already run intent triage. Remove that token, treat the rest as the request, and skip Step 0.75.

**Check for an existing checkpoint first:**

The newest checkpoints are already under "Where things stand" above. Run the command below only if that block is missing or out of date.

```bash
ls .autofeature/checkpoints/ 2>/dev/null | sort -r | head -5
```

A checkpoint marked `finished` (it says `Status: SHIPPED`, or its next step is `done`) is not one to
resume. Leave those out. If none is left, go straight on without asking.

If the request plainly starts something new, start fresh and say in one line which unfinished run is
still there. If it says to carry on, resume the newest one. Only when it could be either, show them:
> Found previous autofeature checkpoint(s) for this branch:
> - [timestamp] [title] ([status])
>

Then ask with `AskUserQuestion`: **Resume** (carry on from the most recent checkpoint) or **Start fresh** (ignore the checkpoints). Ask with `AskUserQuestion`, not a typed menu: a typed menu ends the turn and hands the run to the session's model.

**A run past Step 6 lives in its working copy.** "Where things stand" lists the working copies of
this repo with their newest checkpoint (`af-worktree list` shows the same). A checkpoint there is a
checkpoint of this repo: offer it the same way. When resuming one, run `af-worktree new <slug>
--repo <repo>` (it answers `REUSED` with the path), work in it by path as Step 6 says, and read the
checkpoint from the working copy.

If resuming: read `.autofeature/checkpoints/[latest].md`, reconstruct context, and jump to the phase indicated in the checkpoint's `next_step` field. Agents from before the resume are gone: spawn fresh ones and pass them the brief and checkpoint paths. Do not message an agent id recorded in an old checkpoint. Also read `.autofeature/coordination.md` if present (for cross-repo runs) — siblings, branch names, ship order.

**Read the counts back.** If the checkpoint has a `## Limits` block, read it and carry on from those numbers (fix attempts, review rounds, simplify rounds, fix rounds, agents started, last failure). Do not restart them at zero and do not trust any count remembered from before the resume or summary. A limit already reached stays reached: report it and wait (`orchestrator/run-limits.md` sections 3 and 4). This holds in AUTOMATED mode too.

---

## Final Output

The user reads the top four lines and may stop there, so those carry what they would otherwise ask.
Write it in their words: no step numbers, no bare pull request numbers (say what it is, with the link),
no names of internal agents or files above the details line.

```
[READY | NOT READY]: [the feature, in one plain sentence. For NOT READY, what is in the way]
Where it is:   built [yes] · merged [to main | no] · deployed [dev, seen live 14:02 | no] · store [uploaded, build 41 | no | n/a]
Not tested:    [each thing nobody has seen working, and why. "Nothing" only when that is true]
Left for you:  [numbered, only what needs them: a sign-in, an approval, a device, a decision. Or "Nothing"]

Assumed:       [each choice the run made that they might have made differently. Or "Nothing"]
Seen working:  [as which user, on which platform, in which build. How many rounds until one was clean]
Elsewhere:     [the same change on the product's other apps: has it / does not / not looked. Or "n/a"]
Pull request:  [link per repo, with what it is]

--- details ---
Scope: [tier] · Branch: feature/[slug] · Working copy: [path] (kept until the pull request is merged)
Specialists: [the ones used] · Files: N created, M modified
Tests: K written; [the last run's own result line]
Review: N fixed by the run, M approved, K skipped (each with its reason) · Security: [N issues / n/a]
Patterns: [conforms / N findings / N write-backs / n/a] · Simplify: [N improvements / n/a]
Project file: [lines added / none]
Feature Brief: .autofeature/designs/[slug]-[date].md
Test Manifest: .autofeature/tests/[slug]-[date].md (/autofeature:test drives it again. Skipped for micro)
```

- **Every word in "Where it is" was looked at,** not inferred: merged from `gh pr view`, deployed from the
  running app, uploaded from the store or the session that did it. Not looked is "not checked".
- **READY means** the tests passed, the real app was driven and the last round was clean. With anything
  that matters under "Not tested", it is NOT READY.
- **Leftovers are done, not listed.** Before writing the report, go through what would go under "Not
  tested" and "Left for you" and do every one the run can do itself.
- **Started from an Ardour handoff:** what was left out goes under "Left for you" with the question it waits
  on, and the block for the Ardour team (`orchestrator/ardour-pack.md` section 2g) is printed after the details.
