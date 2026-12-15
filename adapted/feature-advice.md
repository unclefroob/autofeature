---
status: CUSTOM
description: Focused review of ONE proposed feature — the one the user is describing right now. A lean Workflow scans only the relevant code, runs a product advisor + a build advisor in parallel, and synthesizes one opinionated recommendation on whether and how to build it. Scoped to the feature, NOT the whole product (that's feature-product-review.md).
---

# Feature Advice (Scoped Feature Review)

Looks at **one feature** — the one under discussion — and returns an **opinion** plus **concrete
build advice**. It does **not** audit the product, map every surface, or hunt for unrelated gaps
(that's `feature-product-review.md`). It answers two questions about *this* feature:

1. **Is it worth building, and what's the sharpest version?** (product opinion)
2. **How should it be built, in this codebase?** (engineering advice)

The mechanism is a lean **Workflow**:

```
Scan only the code relevant to this feature
  → product advisor ∥ build advisor (parallel, independent perspectives)
    → synthesize one opinionated recommendation + ordered build plan
```

No whole-product map, no adversarial verify phase — this is design advice, not a gap audit. ~4
agents, fast.

---

## Capturing the feature ("in context")

The feature comes from **what the user is talking about**, not a fixed argument. Before running the
workflow, the caller distills a single clear **`FEATURE`** string from:
- the text after `/autofeature:feature-review`, if any, and
- the **recent conversation** (the feature the user has been describing).

If the feature is genuinely ambiguous, ask **one** quick clarifying question, then proceed. Pass the
distilled `FEATURE` (and any constraints the user stated) into the workflow.

---

## Running the review

The script is shipped with the plugin at `workflow-scripts/feature-review.js`. The command
(`.claude/commands/feature-review.md`) starts it by path, so nothing is retyped:

```
Workflow({ scriptPath: "<plugin root>/workflow-scripts/feature-review.js", args: { repo, feature, notes } })
```

**Inputs** (`args` is a JSON object, not a string):

| Input | Required | Meaning |
|-------|----------|---------|
| `repo` | yes | Repo root the Scan phase reads (usually the current directory) |
| `feature` | yes | The distilled feature under discussion |
| `notes` | no | Constraints or goals the user stated, or `''` |

The script throws straight away if `repo` or `feature` is missing (an empty value or the literal
string `undefined` counts as missing), so no agents are spent on a generic review.

**What it runs** (4 agents, all on Sonnet): a Scan agent that finds only the code this feature
touches, then a product advisor (the registered `autofeature:product-strategist` agent, told to
apply its CEO and PM lenses to this one feature) in parallel with an inline build advisor, then a
synthesis agent. If one advisor fails the synthesis runs on the other and the report says so.

**What it returns:** `feature`, `stack`, `opinion`, `recommendedApproach`, `scope { mvp,
fastFollow, cut }`, `buildPlan`, `risks`, `openQuestions`, `readyToBuild`,
`suggestedAutofeaturePrompt`, `lost` (advisors that failed), and `report`: the finished text in
the format below.

---

## Report output

The script builds this text in code and returns it as `report`. Print it as it is:

```
=== Feature Review: [feature] ===
Stack: [stack]

Opinion
  [opinion — take a clear stance]

Recommended approach
  [recommendedApproach]

Scope
  Build now (MVP):  [mvp …]
  Fast-follow:      [fastFollow …]
  Cut / defer:      [cut …]

Build plan
  1. [step]
  2. [step]
  …

Risks & edge cases
  - [risk]

Open questions
  - [question]

Ready to build? → /autofeature [suggestedAutofeaturePrompt]
```

When `readyToBuild` is false the script puts a line at the top saying the open questions come
first. After printing, offer to kick off the run if `readyToBuild` is true, or ask the open
questions if it is false.

---

## Relationship to the other review commands

| Command | Scope | Output |
|---------|-------|--------|
| `/autofeature:feature-review` (this) | **One feature** under discussion | Opinion + how to build it |
| `/autofeature:product-review` | **Whole product** (or a feature *in product context*) | Gaps & broken flows across the product |
| `/autofeature:scope` | One feature | Just the size tier + fan-out it implies |
| `/autofeature` | One feature | Actually builds and ships it |

Natural flow: `feature-review` (should we / how?) → `/autofeature` (build it).

## Guardrails

- **Stay scoped.** This reviews the feature under discussion — not the product. If the user wants a
  product-wide audit, point them at `/autofeature:product-review`.
- **Be opinionated.** The value is a clear stance, not a hedge. Recommend, with reasons.
- **Advice, not code.** This command does not branch, write, or ship. Building is `/autofeature`'s job.
