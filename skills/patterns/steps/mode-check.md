## Step 4 (CHECK MODE): Diff Conformance

Requires `PATTERNS_FILE` — if absent, say so and suggest running the audit; exit cleanly (the
pipeline treats "no patterns file" as a silent skip, not an error).

The branch and changed files are already under "Where things stand" in the main file. Run the commands below only if that block is missing or out of date.

Spawn one agent (read-only):

```
Agent({
  run_in_background: false,
  description: "Patterns check — branch diff",
  subagent_type: "general-purpose",
  model: "sonnet",   // orchestrator/model-tiers.md
  prompt: "Read [PATTERNS_FILE] and the 'Check procedure' in
  ${CLAUDE_PLUGIN_ROOT}/adapted/feature-patterns-audit.md.
  Repo: [pwd]. Scope: files changed vs the base branch (the `base:` line of `af-detect --online`,
  written out in the same Bash call as the diff; fall back to staged changes).

  Check ONLY the changed files, ONLY against: Canonical/Banned entries for the dimensions each
  file touches, the canonical-helper registry (did the diff re-derive a registered question?),
  and the auth-coverage invariant for any new/changed route.

  Return `Patterns check: CONFORMS` or a violations list — file:line · canon rule · fix — with
  🔴/🟡/🟢 severity, plus ⚖ areas the diff touches (informational). No edits. Under 600 words."
})
```

Report the result. DRAFT canon → prefix findings with `(advisory — canon is DRAFT)`. When invoked
from the pipeline (Step 9), findings join the Fix-First triage queue; standalone, offer
`/autofeature:patterns fix: <area>` for anything systemic.
