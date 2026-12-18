## Step 0.75: Intent Triage

Not every request is a build. "Have a look into the iOS app and see how the styles are" wants a
report, from a SwiftUI specialist, on Sonnet — not a Feature Brief and a branch.

Read and follow `${CLAUDE_PLUGIN_ROOT}/orchestrator/task-router.md` with `FEATURE_REQUEST`. It classifies
the intent, resolves the target repo, picks the route and model, and emits a Route Card.

- **Route is the `/autofeature` pipeline** (`build`/`fix` with no more specific command) → continue to
  Step 1 with `FEATURE_REQUEST` unchanged. Carry the resolved `TARGET_REPO` into Step 2.
- **Any other route** → dispatch it as the router says and **stop this pipeline**. No mode question,
  no brief, no branch, no pipeline tasks.

Skip this step (straight to Step 1) when resuming a checkpoint, when Step 0.5 loaded a Trello card,
when Step 0.6 loaded an Ardour handoff, or
when the request starts with `build:` or `fix:` — the user has already said it is a build. A mode
keyword alone doesn't skip triage: a clear build passes through it without a question anyway.
