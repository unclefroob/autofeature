# AUDIT MODE

## Step 2: Baseline (audit is read-only, but the baseline is the headline)

Run `typecheck` and `test`. Record the result. **A red baseline is the finding that outranks every layering finding** — report it first and do not bury it under structural advice. It also means `fix` mode cannot run.

## Step 3: Scan

Delegate the scan so the orchestrator's context stays clean; keep only the report.

```
Agent({
  run_in_background: false,
  description: "Backend API standard scan",
  subagent_type: "Explore",
  model: "sonnet",   // layering judgment, not enumeration — orchestrator/model-tiers.md
  prompt: "Read ${CLAUDE_PLUGIN_ROOT}/backend/api-standard.md (the layer contracts and the V1-V14
  violation catalogue) and ${CLAUDE_PLUGIN_ROOT}/backend/stack-profiles.md (the per-stack tells).
  Repo: [target]. Detected profile: [profile line from Step 0].

  Audit every domain against V1-V14, using the tells appropriate to THIS stack — `.find(`
  `.aggregate(` `.create(` for Mongoose, `prisma.` for Prisma, `getRepository(`/`.manager.` for
  TypeORM, raw SQL for query builders. Do not report a tell from a stack this repo does not use.

  Per domain return: violations found, each with file:line evidence and its catalogue ID; the
  service surface that SHOULD exist; which existing services it should reuse instead of
  re-implementing; which helpers should be hoisted to shared modules; and whether it has service
  unit tests or only route tests.

  Then repo-level: helpers duplicated across domains (V5), anything re-deriving permissions
  outside the access resolver (V11), and the balance between the two test tiers.

  Evidence, not impressions — every finding carries a file:line. If a domain is compliant, say so
  in one line rather than manufacturing a finding."
})
```

Produce a ranked report. Per domain:

- the violations found, each with `file:line` evidence and its catalogue ID
- the proposed service surface (the functions that should exist)
- which **existing** services it should reuse instead of re-implementing
- which helpers should be hoisted to shared modules
- test-tier gap: does it have service unit tests, or only route tests?

Then a repo-level section: duplicated helpers across domains (V5), anything re-deriving permissions (V11), and the test-tier balance.

**Rank by risk, not by clause order.** 🔴 rows first — a scoped-auth violation (V3) matters more than ten duplicated helpers. Order the fix backlog by which violations can actually hurt someone.

**Separate bugs from violations.** If the scan finds a genuine defect — a rule that is *wrong*, not just misplaced — report it in its own section. Do not fold it into the refactor backlog; see the Guardrails.

Present the report. In audit mode, stop here and ask whether to proceed to `fix`, and on which domains.
