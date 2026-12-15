## Step 3 (FIX MODE): Apply the Rewrites

Copy fixes are micro-tier (string literals only) — apply directly, no autofeature pipeline.

If entered via `fix:` without a prior audit this session, first run Step 2 scoped to
`FIX_SCOPE`, then continue here.

### 3a. Branch

If the working tree is clean and on a default branch, create `copy/de-ai-[YYYY-MM-DD]`.

The branch and working-tree state are already under "Where things stand" in the main file. Run the commands below only if that block is missing or out of date.

If the user is already on a feature branch or has uncommitted work, stay put and say so.

### 3b. Rewrite fan-out

One agent per `bucket` in the audit workflow's `findings` (in scope for `FIX_SCOPE`),
**single parallel message**:

```
Agent({
  run_in_background: false,
  description: "Copy rewrite — [bucket name]",
  subagent_type: "general-purpose",
  model: "opus",   // writing quality is the whole point — orchestrator/model-tiers.md (borderline: drop to sonnet for in-app/low-visibility buckets)
  prompt: "Read the rewrite rules in ${CLAUDE_PLUGIN_ROOT}/adapted/feature-copy-audit.md.
  Voice file: [VOICE_FILE path or 'none'].
  Apply these findings from [COPY_AUDIT_PATH]: [the bucket's findings from the workflow result, with every location + suggested rewrite].

  For each: open the file, locate the string, replace it. You may improve on the suggested
  rewrite if you can do better under the rules — but:
  - Edit string literals / JSX text nodes ONLY. Never change identifiers, keys, logic, props order, or markup structure.
  - Preserve interpolation tokens ({name}, %s, ${...}) exactly.
  - Skip anything marked 'flag-only' — list it back instead.
  - Keep button labels ≤3 words, verb-first.

  Return: list of edits made (file:line, old → new) and anything skipped with reason."
})
```

### 3c. Verify and summarize

- Re-run the punctuation/vocab grep candidates from the methodology over the edited files —
  confirm the flagged tells are gone (or consciously exempted).
- Run the project's typecheck/build if one exists (`npm run typecheck || npm run build`) —
  string edits shouldn't break it, but interpolation mistakes would.
- Show the user a diff summary (`git diff --stat` + the 5 most visible before/afters) and
  the skipped/flag-only list. Do **not** commit — leave the diff for the user to review,
  and point them at `/autofeature [skip-product-review] <…>` or their normal flow to ship.
