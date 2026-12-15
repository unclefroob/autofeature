# AutoFeature Agent Fleet

The files in `agents/` are registered plugin agents. The orchestrator spawns them by name as `autofeature:<name>`. Each file's header sets the agent's description, tools, model, effort and turn limit (`maxTurns`), so the agent runs with those settings wherever the plugin is installed.

## Roster

Model, effort, tools and turn limit are copied from each file's header. "All" tools means the header sets no `tools:` line.

| Agent | Stack / Domain | Model / effort | Tools | Turns | Spawned when |
|-------|----------------|----------------|-------|-------|--------------|
| [`express-mongo-architect`](../agents/express-mongo-architect.md) | Express.js + Mongoose backend | sonnet / medium | All | 200 | Backend changes (routes, controllers, models, middleware) |
| [`react-architect`](../agents/react-architect.md) | React web (Vite/Next/CRA/Remix) | sonnet / medium | All | 200 | Web frontend changes |
| [`react-native-architect`](../agents/react-native-architect.md) | React Native (Expo or bare) | sonnet / medium | All | 200 | Mobile changes |
| [`swift-architect`](../agents/swift-architect.md) | Swift native (iOS, macOS, watchOS) | sonnet / medium | All | 200 | Native Apple platform changes. Preloads two skills from the `all-ios-skills` plugin. |
| [`kotlin-compose-architect`](../agents/kotlin-compose-architect.md) | Native Android (Kotlin + Jetpack Compose) | sonnet / medium | All | 200 | Android changes. Follows the repo's own conventions; the Ritchies app's rules (no Retrofit/Koin/repository/nav-graph, iOS parity) live in `ritchies/android-conventions.md`. Cites neutral `rcosteira79/android-skills` for idiom depth. |
| [`seo-architect`](../agents/seo-architect.md) | SEO for React/Vite/Netlify | sonnet / medium | All | 150 | SEO fixes through the pipeline (`/autofeature:seo fix`) |
| [`mongo-data-modeler`](../agents/mongo-data-modeler.md) | MongoDB schema + queries + indexes | sonnet / medium | Read, Glob, Grep, Bash, Edit, Write | 60 | New collection, schema change, index proposal, migration, or query plan concern |
| [`api-contract-broker`](../agents/api-contract-broker.md) | Cross-repo coordination | sonnet / medium | Read, Glob, Grep, Bash, Edit, Write | 60 | Backend + frontend(s) touched in same run |
| [`planner`](../agents/planner.md) | Engineering plan for one feature | sonnet / medium | Read, Glob, Grep, Edit, Write | 80 | `/autofeature` Step 5a. Writes the plan into the Feature Brief and returns a short summary |
| [`stack-surveyor`](../agents/stack-surveyor.md) | Read-only survey of one repo | sonnet / medium | Read, Glob, Grep | 60 | `/autofeature:do` questions such as "how are the styles in the iOS app" |
| [`product-strategist`](../agents/product-strategist.md) | Product review (CEO / PM / flow-walker) | sonnet / medium | Read, Glob, Grep | 80 | Pre-build product review (Step 4.5) and standalone `/autofeature:product-review` |
| [`market-analyst`](../agents/market-analyst.md) | Market demand + sizing (TAM/SAM/SOM) | sonnet / medium | Read, Glob, Grep, WebSearch, WebFetch | 50 | Standalone `/autofeature:market-review` |
| [`market-gap-analyst`](../agents/market-gap-analyst.md) | Competitive landscape + white space | sonnet / medium | Read, Glob, Grep, WebSearch, WebFetch | 50 | Standalone `/autofeature:market-review` |
| [`vc-analyst`](../agents/vc-analyst.md) | Fundability (venture-scale, comps, verdict) | sonnet / medium | Read, Glob, Grep, WebSearch, WebFetch | 50 | Standalone `/autofeature:market-review` |
| [`bear-case-analyst`](../agents/bear-case-analyst.md) | Adversarial skeptic (why it fails) | opus / high | Read, Glob, Grep, WebSearch, WebFetch | 50 | Standalone `/autofeature:market-review` |
| [`test-runner`](../agents/test-runner.md) | Test execution + summary | sonnet / low | Bash, Read, Glob, Grep, Monitor, TaskStop | 60 | Verify gate (Step 6) — keeps test logs out of orchestrator context. Keeps a per-repo baseline in agent memory (`memory: user`). |

**Read-only by tool list.** The four analysts (`market-analyst`, `market-gap-analyst`, `vc-analyst`, `bear-case-analyst`) have Read, Glob, Grep, WebSearch and WebFetch. `product-strategist` and `stack-surveyor` have Read, Glob and Grep. None of them can edit files or run commands. `test-runner` can run commands, and its memory gives it file tools that its instructions keep to its own memory folder. `planner` can read the repo and edit the Feature Brief but cannot run anything. The architects, `mongo-data-modeler` and `api-contract-broker` can write.

## Invocation pattern

The orchestrator spawns an agent by name, and the prompt carries only the job:

```
Agent({
  description: "Backend design",
  subagent_type: "autofeature:express-mongo-architect",
  model: "sonnet",   // from the Model Plan
  prompt: "<the job only: mode, paths, inputs, what to return>"
})
```

For parallel fan-out, send multiple Agent calls in a single message.

**Model.** The spawn's `model:` overrides the header. This is how a rule raises one task to Opus for one run. A spawn that forgets `model:` falls back to the header, never to the session's model. Policy lives in `orchestrator/model-tiers.md`: Sonnet is the workhorse, Opus is the top of the automatic ladder, and Fable runs only when the request says `model: fable`.

**Continue, don't respawn.** An architect that produced a design already holds its scan of the repo. The step from design to implement, and the first retry, continue the same agent with `SendMessage`. A step up in model, or a resumed session, needs a new agent, because a running agent cannot change model and an old agent id after a resume would revive a stale agent. A continued agent answers through a finished notice, and a finished notice starts a new turn on the session's model, so a run on a Fable session that did not ask for Fable spawns a new agent in place of continuing one.

**Foreground.** Every `Agent` call passes `run_in_background: false`. A call that leaves it out can be sent to the background, and waiting on a background agent hands the rest of the run to the session's model.

**Turn limit.** An agent that reaches its `maxTurns` limit comes back empty. Message it once to report what it has done, what is left and what blocked it, and count that as a failed attempt on the retry ladder in `model-tiers.md`.

Why this pattern:
- The header travels with the agent, so tools, model, effort and turn limit cannot be forgotten at the spawn
- Edit a file, reload the plugin, and the next spawn picks up the change
- Read-only roles are enforced by the tool list, not by a sentence in the prompt

**Survey.** Questions like "how are the styles in the iOS app" go from `orchestrator/task-router.md`
to `stack-surveyor`, which is read-only by tool list (Read, Glob, Grep). It reads the matching
architect file once for that stack's standards, skips the architect's design and implement sections,
and reports with file:line citations, grep counts, ranked findings and at most 3 suggested next
prompts.

**Exception — the review/analysis agents** (`product-strategist`, and the market-review quartet
`market-analyst` / `market-gap-analyst` / `vc-analyst` / `bear-case-analyst`): these are driven by
the **Workflow** tool, not the `Agent`-fan-out pattern above. The orchestrator does not spawn them
by name; instead the matching `adapted/*.md` methodology carries a Workflow
script whose `agent()` calls embed the lens/analyst prompts. The agent files are the **editable
specs** (rubric, what each role owns, output contract) — when you change one, mirror the change into
that script's inline prompts (workflows run in a sandbox and can't read the file at runtime).

| Agent | Editable spec | Operational prompts run in |
|-------|---------------|----------------------------|
| `product-strategist` | `agents/product-strategist.md` | `adapted/feature-product-review.md` |
| `market-analyst` / `market-gap-analyst` / `vc-analyst` / `bear-case-analyst` | the four `agents/*.md` | `adapted/market-review.md` |

These review agents communicate via the **Workflow's structured return**, not the Feature Brief —
they don't append brief sections.

## Calling multiple in parallel

For cross-stack or cross-repo features, spawn architects concurrently:

```
[single message containing:]
Agent({ description: "Backend design", subagent_type: "autofeature:express-mongo-architect", model: "sonnet", prompt: "<job spec>" })
Agent({ description: "Mobile design", subagent_type: "autofeature:react-native-architect", model: "sonnet", prompt: "<job spec>" })
Agent({ description: "Data model review", subagent_type: "autofeature:mongo-data-modeler", model: "sonnet", prompt: "<job spec>" })
```

After all three return, run `api-contract-broker` to reconcile their plans. The broker is sequential (it consumes their outputs).

## Handing off between agents

Agents communicate by writing to the Feature Brief, not by direct messaging. Each agent appends a clearly-headed section. The orchestrator reads the brief between phases.

Sections an agent may write:
- `## Backend Plan (express-mongo-architect)`
- `## Frontend Plan (react-architect)` or `## Mobile Plan (react-native-architect)` or `## Native Plan (swift-architect)`
- `## Data Model Review (mongo-data-modeler)`
- `## API Contract (api-contract-broker)`
- `## Scope` (orchestrator, via scope-gate)
- `## Product Review` (orchestrator, via the product-review Workflow — pre-build gaps & flows)
- `## Test Run: [unit|e2e|integration]` (test-runner — these can be transient, not always appended)

## Adding a new agent

1. Create `<name>.md` in `agents/` following the format of existing agents (frontmatter with `name`, `description`, `tools` where it should be limited, `model`, `effort`, `maxTurns`, then role + process + cheat-sheet + escalation rules).
2. Update the roster table in this file.
3. Wire it into the orchestrator (`.claude/commands/autofeature.md`) at the appropriate phase.
4. Add a row to `MANIFEST.md` at the project root.

## Calling outside autofeature

These agents are also useful standalone. With the plugin installed, ask for one by name, or spawn it:

```
Agent({
  description: "Backend design",
  subagent_type: "autofeature:express-mongo-architect",
  model: "sonnet",
  prompt: "Job: Design the backend for [feature]. Repo: [path]. Mode: design."
})
```
