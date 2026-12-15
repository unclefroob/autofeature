# FIX MODE

The behaviour-preserving refactor, inherited from `api-standards` and generalised.

## Step 7: Scope

`fix <domain>` → that domain. `fix all` → every violating domain, ordered by severity from the audit, confirmed via `AskUserQuestion` before touching code.

## Step 8: Shared-helper extraction (barrier — once, first)

If the audit found helpers used by 2+ domains (V5), extract them before any per-domain work, because this pass edits multiple domains coherently:

1. Create the shared module in the service layer.
2. Update every importer; delete the local copies.
3. Add unit tests for the pure helpers.
4. Verify: typecheck + tests still identical-green. Commit as its own step.

## Step 9: Per-domain refactor

For each in-scope domain, spawn the stack's architect with a **REFACTOR** job.

```
Agent({
  run_in_background: false,
  description: "Backend refactor — [domain]",
  subagent_type: "autofeature:express-mongo-architect",
  model: "sonnet",   // behaviour-preserving refactor — orchestrator/model-tiers.md
  prompt: "Mode: REFACTOR — behaviour-preserving. Repo: [target]. Profile: [profile line].
  Standard: [inlined ${CLAUDE_PLUGIN_ROOT}/backend/api-standard.md]
  Audit findings for this domain: [the V-IDs and file:line evidence from Step 3]
  Baseline: [pre-existing test count, green]

  [the job spec below]"
})
```

The job spec, verbatim intent:

> Refactor `<domain>` to route → controller → service → model, **without changing any endpoint's behaviour**. Move ALL business logic and data-layer queries from the controller into the domain's service module (HTTP-agnostic function module, matching this repo's existing service style). Leave the controller as: parse → resolve access → call the service → shape the SAME response → `try/catch → next`. Reuse existing services — do not re-implement. Do NOT touch the route file, the model, or any response shape. Add service unit tests. The existing route tests must pass UNCHANGED — **if you need to edit one, you changed behaviour; stop and flag it.**

Domains that only need thinning can run in parallel. One domain = one reviewable commit.

## Step 10: Verify — identical-green, honest

After each domain (checkpoint) or at the end (automated):

- `typecheck` clean.
- `test` — pre-existing test count matches the baseline and stays green. New service unit tests ADD to the count. **No pre-existing route test may change or fail.** If one had to change, the refactor altered behaviour — revert and reconsider.
- `build` clean.

Report before/after counts explicitly (e.g. "122/122 route tests green before and after; +14 new service unit tests → 136/136"). **Never claim green without running it.** If a gate could not be run, say which and why — an unrun gate is not a passed gate.
