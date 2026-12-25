## Step 0.5: Trello Card Detection (if URL present)

**Scan the feature request for a Trello card URL:**

Look for `trello.com/c/` anywhere in the ARGUMENTS string.

**If found:**

Read and follow `${CLAUDE_PLUGIN_ROOT}/orchestrator/trello-scope.md`. That file handles:
- MCP availability check (graceful fallback if not connected)
- Fetching card name, description, labels, checklists via `mcp__trello__*` tools
- Generating a technical scope analysis
- In CHECKPOINT mode, a preview with 4 options (post + use card / post + use prompt / skip post + use card / skip entirely). In AUTOMATED mode (the owner file, the setting or the request says so, read as in Step 1) the card is used, nothing is posted and nothing is asked
- Posting the scope comment to the Trello card (if approved)

On return, `FEATURE_REQUEST` is set to either the card content or the original prompt depending on the user's choice. Use `FEATURE_REQUEST` as the canonical input for all downstream steps (Step 1 mode detection, Step 2 interrogation, Step 3 scope gate).

If `trello-scope.md` set `TRELLO_SCOPE_TIER`, skip the scope gate classification in Step 3 and use that value directly.

**If not found:** Skip this step entirely. `FEATURE_REQUEST` = original ARGUMENTS.
