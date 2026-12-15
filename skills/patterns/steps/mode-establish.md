## Step 3 (ESTABLISH MODE): Activate the Canon + Wire Enforcement

Establish is **always interactive** — never run it from inside a pipeline.

1. **Preconditions:** a DRAFT `patterns.md` + audit report exist. Missing → run Step 2 first, then
   continue. Already ACTIVE → confirm the user wants to re-open it (re-establish), else exit.
2. **Resolve decisions:** one batched AskUserQuestion covering every `⚖ PROPOSED` entry — each
   option list led by the audit's recommendation. No decision may be resolved silently.
3. **Finalize:** apply the decisions to `patterns.md`, set `status: ACTIVE`, date the Decisions log.
4. **Enforcement menu** (per methodology; ask once which items to apply, default = ratchet + husky):
   - eslint `no-restricted-*` rules for expressible Banned variants (messages point at patterns.md)
   - husky pre-push: lint + typecheck
   - local check before shipping — run `/autofeature:patterns check` before each ship (the pipeline
     already runs it in its pre-ship review). Do not add a CI workflow or GitHub Actions: the repo
     owner runs checks locally and does not want CI.
   - dead-scaffolding removal — one commit each, fresh zero-usage grep evidence in the commit body
   - doc pointer from the repo's architecture/CLAUDE doc to patterns.md
5. **Branch + commits:** work on `patterns/establish-[YYYY-MM-DD]`, bisectable commits
   (canon file → ratchet → hooks → deletions). Run the repo's lint + typecheck + test commands once
   each, with a time limit, into a log under `.autofeature/logs/` (follow
   `${CLAUDE_PLUGIN_ROOT}/orchestrator/run-limits.md` section 1); paste the real end of each log. Present the diff summary. Push / PR only if the user says so.
