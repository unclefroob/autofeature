## Step 5: Technical Planning

**Started from an Ardour handoff?** Add to the planner's prompt and to every architect's, in 5b and
again in Step 7: the Flow Map path, the pack's `shots/` path, the copied `design-system.md` (use
those components before making one) and a line saying the brief's "Decisions already made" and
"Rules that always apply for this client" are settled. The brief's Design fit is what gets built. The
pack's pictures are the approved design for 5a3: do not make or show another for a screen they cover.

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

### 5a2. Two checks before anything is built

**Is it allowed?** When the feature leans on somebody else's service or shop (payments, a store, an
email or message sender, a map, a login provider, an AI model), read that party's own current rules
for this use: the kinds of business a payment provider refuses, the store's review rules, the terms of
the API. One search and one page per party is enough. A feature the provider forbids is a **User
Challenge** now. Found after the build, it is a feature nobody can use. Write what was read, with the
link, into the brief.

**What does it cost?** Say in the brief, in money, what the feature adds each month and what building
or testing it will spend. "Nothing" is worth a line too. A free route that does the job is the
recommended one. Paid calls during the run follow run-limits section 6.

### 5a3. Designs first, for new screens

When the plan adds a screen or reshapes one, and no approved design exists, make one before the
architects plan it:

- A single HTML page per flow in `.autofeature/designs/[slug]-screens/`, using the app's **real**
  colours, type, spacing and components, with the empty, loading and error states, phone size first
  when the product is used on a phone. Use the design skill this session has (`ui-ux-pro-max`,
  `frontend-design` or the product's own). If the user keeps naming one, that is the one.
- Before showing it, look at it as a stranger would and fix what is there: too much text, filler
  badges, pills and cards, anything invented (numbers, reviews, features), copy that explains or
  disclaims where it should help.
- **Show it and wait** when the request asks for designs or wireframes, when the owner file says
  `designs: first`, or in CHECKPOINT mode. Otherwise show it and carry on.
- An approved design is the specification. The build matches it, and a difference is a finding (8f).

Skip it for a change to an existing screen that moves nothing, and for `micro` tier.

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
