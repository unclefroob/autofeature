## Step 5 (FIX MODE): Converge One Drift Area

Convergence is code-semantics work — hand it to the pipeline, never edit inline here.

1. If `FIX_SCOPE` names a drift area from a prior audit, pull its canon entry + file list from
   `AUDIT_PATH`; otherwise run the Step 2 census workflow with `focus: "<FIX_SCOPE>"` first.
2. Compose the feature request:
   `[skip-product-review] Pattern convergence: migrate [drift area] to the canonical form in
   .autofeature/patterns.md ([canon entry]). Files: [list from audit]. No behavior changes;
   tests must stay green.`
3. `Skill({ skill: "autofeature:autofeature", args: "[composed request]" })`
4. One drift area per run — convergence PRs must stay reviewable. When every area is to be fixed
   (`orchestrator/decisions.md` section 3), it is one run with one commit per area.
