## Step 4: Cross-Repo Detection

If scope tier ∈ {`cross-repo`} OR the feature description mentions multiple surfaces:

Read and follow `${CLAUDE_PLUGIN_ROOT}/orchestrator/cross-repo-detect.md`.

If siblings are found and selected:
- Write `.autofeature/coordination.md` listing siblings, branch name, ship order
- All subsequent file paths in the run are relative to a "current target repo" that the orchestrator iterates over

For non-cross-repo tiers: skip this step.
