## Step 3: Scope Gate

Read and follow `${CLAUDE_PLUGIN_ROOT}/orchestrator/scope-gate.md`.

Classify into: `micro | single-layer | cross-stack | cross-repo`. Append the `## Scope` section to the Feature Brief.

**CHECKPOINT** mode: show the classification before proceeding (per scope-gate.md).

**Started from an Ardour handoff?** Classify from the repositories and layers under "Existing Code
to Touch" and the classes in the Design fit. If the pack has a `sizing.md`, show it beside the
tier. It does not set the tier.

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
