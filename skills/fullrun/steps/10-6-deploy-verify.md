## Step 10.6: Deploy Verification

**Runs after:** Step 10 (Ship — PR created, branch pushed)
**Runs before:** Step 11 (Cleanup Checkpoint)

(This is Step 10.6 so it does not clash with Step 10.5 of the autofeature pipeline (`skills/autofeature/steps/10-5-test-manifest.md`), which emits the Test Manifest. Do both: the manifest first, then this.)

Every wait in this step (deploy to finish, preview URL to answer) is counted and has a deadline from `orchestrator/run-limits.md` section 2. Follow `${CLAUDE_PLUGIN_ROOT}/orchestrator/run-limits.md`.

Read and follow `${CLAUDE_PLUGIN_ROOT}/adapted/feature-deploy-verify.md`.

Pass it the following context:
- `HAS_NETLIFY`, `NETLIFY_SITE_ID`, `NETLIFY_SITE_NAME`
- `HAS_RAILWAY`, `RAILWAY_PROJECT_ID`, `RAILWAY_SERVICE_NAME`
- `HAS_E2E`, `E2E_TOOL`
- Current branch name
- PR number (from Step 10 output)
- The plugin folder `${CLAUDE_PLUGIN_ROOT}` (for test-runner.md reference)

The current branch name is already under "Where things stand" in the main file. Run `af-context build` again only if that block is missing or out of date.
