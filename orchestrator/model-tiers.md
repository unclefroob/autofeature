---
status: CUSTOM
description: Model and effort policy for the autofeature agent fleet. Sonnet is the workhorse and Opus is the top of the automatic ladder. Fable runs only when the request asks for it, and then only for the judgement steps. Every agent header, every spawn, every Explore or Plan call, every workflow agent() call and every command header names a model, so nothing falls through to the session's model. Read by autofeature.md and the review/market/seo/test/copy commands when fanning out.
---

# Model Tiers — cost/quality policy for the fleet

**Problem:** anything that does not name a model takes the session's model. Launch `/autofeature`
from an Opus session and every unnamed Explore, architect, reviewer, test-runner and analyst runs on
Opus. Launch it from a Fable session and they all run on Fable. This file gives each task a role,
maps each role to a model in one table, and says when a run may raise a task.

## Roles (the one table that names models)

Every other table in the plugin may use the model names below. When a model changes, change this
table and the agent headers, nothing else.

| Role | Model | Effort | Used for |
|------|-------|--------|----------|
| `mechanical` | `sonnet` | `low` | Running tests and parsing the output, surface maps, citation re-fetch, smoke runs |
| `workhorse` | `sonnet` | `medium` | Design, implementation, review passes, analysis, surveys |
| `judgement` | `opus` | `high` | Fixed pins and anything an escalation rule raises |
| `asked-only` | `fable` | `high` | The judgement steps, **only** when the user asks (`model: fable`, plain words, or the owner file) |

**Floor: Sonnet.** No agent runs below Sonnet. A request or override that names `haiku` is treated as
`sonnet`: the mechanical outputs feed reviews and gates, and a missed failure costs more than the
saving.

**Ceiling: Opus, unless asked.** No rule, profile or retry reaches Fable by itself. See "Fable only
when asked" below.

Use the generic aliases (`sonnet`, `opus`, `fable`), never pinned IDs, so they track the latest model
in each tier.

## How a model gets chosen (and where it can leak)

Four things choose a model. Each one must name it.

1. **Registered agents.** Every file in `agents/` has `model:` and `effort:` in its header, so a
   spawn that forgets `model:` falls back to the header, not the session. Spawn them by name:
   `Agent({ subagent_type: "autofeature:<agent>", model: "<from the Model Plan>", ... })`. The spawn's
   `model:` wins over the header, which is how a rule raises one task to Opus for one run. Pass
   `effort:` only when it differs from the header (a task raised to `judgement` gets `effort: "high"`).
2. **Built-in agents (`Explore`, `Plan`, `general-purpose`).** They have no header of ours, so
   **every call names `model:`**. A call without it is a bug. (The pipeline's own **Plan** task is
   run by the registered `planner` agent, not the built-in `Plan`.)
3. **Workflow scripts.** The scripts ship in `workflow-scripts/` and a command runs one by path. Every
   `agent()` call in them names `model`, and names a registered agent (`agentType:
   "autofeature:<agent>"`) wherever one fits.
   - A workflow always reports back through a finished notice, never as the tool's own result.
     So whatever the command does after the workflow runs on the session's model (item 4). That
     is why each script builds the finished report itself and returns it as `report`: the step
     after it only saves and prints, and makes no judgement of its own.
4. **The command's own main loop**, and the Skills it runs in-conversation (`security-review`,
   `simplify`, `frontend-design`, the `seo` skills, `ios-simulator`). Each command header names its
   model (table below). The header holds for every step of the turn the command was typed in. It is
   gone on the user's next message, when the session's own model takes over. So:
   - A question asked with `AskUserQuestion` keeps the turn open, and the header keeps holding. A
     hand-typed A/B/C menu ends the turn. Mid-run choices are always `AskUserQuestion`.
   - **A finished notice is a new turn too.** When an agent or a command is started in the
     background and the turn ends to wait for it, the notice that it finished starts a new turn on
     the session's model. So the main loop never waits that way for work that belongs to the run:
     - Agents are spawned in the foreground: **every `Agent` call passes
       `run_in_background: false`**. Leaving it out is not enough, because a call that leaves it
       out can be sent to the background anyway. Several `Agent` calls in one message still run
       side by side, and the turn stays open until all of them are back.
     - Continuing an agent with `SendMessage` always answers through a finished notice, so the
       main loop is on the session's model from then on. On a Sonnet or Opus session that is
       fine. On a Fable session that did not ask for Fable, do not continue an agent at all (see
       "Continue, don't respawn" below).
     - A slow test or build goes to the `test-runner` agent, which keeps its own model however
       long it waits. A command that will take under 9 minutes may run as one foreground shell
       call with `timeout: 600000`.
     - Measured on 1.55.0: a run launched from a Fable session that put its three designers in
       the background finished on Fable, and most of the cost was loading the whole conversation
       again for a different model. Across seven runs, every call that passed `false` came back
       in the same turn and every call that left it out or passed `true` did not.
   - Where a run does have to stop and wait (a deploy, pull request checks, the Mac hand-off),
     the heavy work is already in agents that name their model. Only the thin orchestration
     follows the session.
   - **Say so once.** If your own environment says you are running on a Fable model while
     orchestrating a command from this plugin, tell the user once, in one line: "This session is on Fable, so the orchestration follows Fable after this turn. Agents stay on Sonnet and
     Opus." Then carry on. Do not repeat it, and do not raise or lower any agent because of it. (The
     environment names the session's model even while the header has the main loop on another one,
     so the line must be true in both cases.)

### Command headers

| Main loop on | Commands | Why |
|--------------|----------|-----|
| `opus` | `autofeature`, `fullrun`, `ritchies`, `award-map`, `award-close`, `award-verify`, `award-audit`, `award-clause-audit` | The main loop makes the scope, escalation, merge and pay-rule decisions itself |
| `sonnet` | every other command | Routing, fan-out and report assembly. The judgement sits in agents that name their model |

A command that hands over to another one in the same turn (`do` and `review` do) keeps its own
header's model for that turn.

---

## Base tiers (profile: BALANCED)

| Role | Tasks |
|------|-------|
| `mechanical` | `test-runner` (run, parse, summary of 2KB or less); market-review **citation re-fetch + classify**; product-review / feature-test / copy-audit / patterns **surface maps**; deploy-verify **smoke run + parse**; scope-gate context Explore; autofeature **build-context Explore** |
| `workhorse` | **Plan** (the `planner` agent, non-cross-repo); **all architects** design **and** implement (`express-mongo`, `react`, `react-native`, `swift`, `kotlin-compose`, `seo`); `stack-surveyor`; `mongo-data-modeler`; `api-contract-broker` (non-cross-repo); **code-review passes** (critical / info / testing / design / devex); feature-advice (scan + advisors + synthesis); product-review **lenses + claim-verify + synthesis**; market/gap/vc **analysts + framing**; copy-audit **audit passes** |
| `judgement` | market-review **managing-partner memo**; **bear-case** adversarial analyst; copy **rewrites** (fix/write modes). Fixed pins: they apply on every run regardless of scope |

Base tiers are what standalone commands (`/autofeature:review`, `:market-review`, `:copy`, …) use.
`/autofeature` starts from them and applies the escalation rules.

---

## Escalation rules (dynamic — `/autofeature`)

Evaluated **once, right after the scope gate** (Step 3), from the Feature Brief (`## Context`,
`## Scope`, the feature request). Each rule that fires raises the named tasks from `workhorse` to
`judgement` for this run only. Rules only raise, never below base tier, and never past `judgement`.

| # | Rule | Fires when | Raise to `judgement` |
|---|------|------------|----------------------|
| **E1** | Cross-repo | Scope tier = `cross-repo` | **Plan**, **api-contract-broker** |
| **E2** | High-risk surface | The feature adds or changes: auth / sessions / tokens / refresh flow; permissions, roles, or tenant isolation; payments, billing, payroll or award/pay calculations; secrets or security headers (CORS/CSP) | **Plan**; the **architect in `design` mode** for each layer that owns the risky code; the **critical review pass** |
| **E3** | Destructive data change | A migration or backfill that rewrites, deletes or re-keys **existing** data (not just an additive field/index) | **mongo-data-modeler**; **Plan** |
| **E4** | Unclear design | Product review (Step 4.5) returned a 🔴 broken-flow finding folded into scope, **or** the planner surfaced a User Challenge that was resolved by changing the approach | the **architects in `design` mode** (runs after Plan, so E4 is re-evaluated when Step 5a returns) |

Not escalated by any rule: implementers (`implement` mode), test-runner, surface maps, the
informational / testing / design / devex review passes. Implementers follow a design that has already
been reviewed; they escalate only via **failure escalation** below.

`micro` scope: no fan-out, no rules apply — the plan is one line (`all sonnet`).

## Failure escalation (dynamic — any command)

When an agent's output fails its gate and the work is handed back for another attempt:

1. **First retry:** the **same agent**, continued with `SendMessage` so it keeps its scan of the
   repo, with the failure evidence attached (test-runner summary, review finding, or the agent's own
   "blocked" note). Same model. (On a Fable session that did not ask for Fable: a new agent on the
   same model, with the evidence, per "Continue, don't respawn" below.)
2. **Second retry:** a **new** agent on `opus` with `effort: "high"`, with both failures attached. A
   step up in model always needs a new agent, because a running agent cannot change model.
3. A failure after the Opus retry → **Emergency Stop**. Ask the user with `AskUserQuestion`. Do not
   retry again by yourself. The question may offer **"Try once on Fable"** next to "I'll look at it"
   and "Stop here". Picking it counts as asking: spawn that one task once with `model: "fable"`,
   record it, and stop for good if it fails.

"Fails its gate" means: an implementer's layer fails the verification gate after its fix, an agent
returns incomplete/blocked on its assigned job, an agent comes back empty at its turn limit, or a
claim-verify agent's verdict is contradicted by the code. Record each escalation in the Model Plan
(`E-fail: [task] → opus — [reason]`).

**An agent that comes back empty at its turn limit** has not finished. Message it once ("Stop
working. Report what you have done, what is left and what blocked you.") and treat what it says as a
failed attempt on this ladder. Do not tell it to carry on.

This ladder is the same as the fix-attempt cap in `orchestrator/run-limits.md` section 3 (first try, one retry on Sonnet, one retry on Opus). The counts are kept in the checkpoint `## Limits` block, not from memory, and the same failure twice stops the ladder early (run-limits sections 3 and 4). Any brief to an agent that will run tests, builds or servers says "follow `orchestrator/run-limits.md`".

## Continue, don't respawn

An architect that produced a design already holds its scan of the repo. Step 7 **continues that
agent** in `implement` mode with `SendMessage` in place of a fresh spawn, and so does the first
retry. Spawn a new agent only when:

- the model has to change (design ran on Opus under a rule and implementation is Sonnet, or the
  second retry steps up to Opus);
- your environment says the session is on a Fable model and the request did not say
  `model: fable`. A continued agent answers through a finished notice, which starts a new turn on
  the session's model, so continuing would move the orchestration onto Fable. Spawn a new agent
  in the foreground and point it at the design in the Feature Brief. It scans the repo again on
  Sonnet, which costs far less than the main loop on Fable;
- the agent is gone (the run was resumed in a new session, where an old agent id would revive a
  stale agent: after a resume, always spawn fresh and pass the brief and checkpoint paths);
- it came back empty at its turn limit twice.

---

## Fable only when asked

Fable runs in exactly three cases, and all are the user asking.

1. **The request says `model: fable`.** The run is `balanced`, except that the judgement steps run
   on Fable: **Plan**, the **`design` row of every task an escalation rule raised** (architects,
   broker, data modeler), and the **critical review pass**. Plan and the critical review pass use
   Fable even when no rule fired, because the user asked. Everything else stays where `balanced`
   puts it: implementers, test-runner, surface maps, analysts and the other review passes stay on
   Sonnet, and the fixed Opus pins stay on Opus.
2. **The user says so in plain words, or in the owner file.** "Use fable for all subagents making code
   changes" puts it on exactly that work: the implementers. "Use fable" with nothing more, or
   `agents-model: fable` in the owner file, means the same as `model: fable`. The latest thing the user said
   wins, and a later "use opus" takes it back.
3. **The user picks "Try once on Fable"** after a step has failed on Opus (failure escalation,
   step 3). One task, one attempt.

Nothing else reaches it. `model: quality` tops out at Opus. Being launched from a Fable session is
not asking: every spawn still names Sonnet or Opus. A `fable` row never appears in a Model Plan
whose profile line is not `fable` and which has no "Try once on Fable" escalation recorded.

---

## Model Plan (written to the Feature Brief)

After the scope gate, the orchestrator appends:

```markdown
## Model Plan

**Profile:** [balanced | economy | quality | fable | forced:<model>]
**Rules fired:** [E1, E2 — or "none"]

| Task | Model | Effort | Why |
|------|-------|--------|-----|
| Plan | opus | high | E2 — changes refresh-token flow |
| express-mongo-architect (design) | opus | high | E2 — owns auth middleware |
| react-architect (design) | sonnet | medium | base |
| implementers | sonnet | medium | base |
| critical review pass | opus | high | E2 |
| test-runner, surface maps | sonnet | low | base |
| everything else | sonnet | medium | base |

**Escalations during run:** [none — appended as they happen]
```

Every later spawn reads its `model:` and `effort:` from this table — don't re-judge per spawn. On
resume, reuse the plan from the brief. In CHECKPOINT mode, show it alongside the scope classification
(the user can change any row).

---

## Profiles and per-run override

A run may pass a fleet-level override in its args:

| Override | Effect |
|----------|--------|
| *(absent)* / `model: balanced` | Base tiers + escalation rules + failure escalation. |
| `model: economy` | Everything on Sonnet **including** the fixed Opus pins. Escalation rules **off**; failure escalation still applies (it's the only route to Opus). |
| `model: quality` | Base tiers, and every escalation rule treated as fired for all tasks it names (Plan, all architects in design mode, broker, data-modeler, critical review → opus). Never Fable. |
| `model: fable` | `balanced`, with the judgement steps on Fable. See "Fable only when asked". |
| `model: opus` / `model: sonnet` | Pin **every** spawned agent to that model. No rules, no failure escalation. |
| `model: haiku` | Treated as `model: sonnet` (floor). |

The override changes only spawned-agent models. The main loop follows the command header for the
first turn and the session after that.
