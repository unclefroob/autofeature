# CREATE MODE

## Step 4: Pick the blueprint

No app entrypoint → **Blueprint A** (greenfield skeleton) from `scaffold.md`, then Blueprint B for the first domain. Entrypoint exists → **Blueprint B** only.

For greenfield, confirm the stack via `AskUserQuestion` before generating — you are choosing the repo's framework, data layer, validator and test runner for years, and inferring that from an empty directory is a guess. For a domain slice into an existing repo, the profile is already detected; do not re-ask.

## Step 5: Reuse pass (before any code)

Grep the existing service layer for logic the new domain needs — access resolution, audit recording, formatting, membership, visibility. **This runs before generation, not after.** A new domain that re-implements the access resolver is a 🔴 on arrival, and the cheapest moment to prevent it is before the file exists.

## Step 6: Generate

Spawn the stack's architect specialist by name — `express-mongo-architect` for Node. It is a registered agent, so its header supplies the standards.

```
Agent({
  run_in_background: false,
  description: "Backend create — [domain]",
  subagent_type: "autofeature:express-mongo-architect",
  model: "sonnet",   // implementation — orchestrator/model-tiers.md
  prompt: "Mode: implement. Repo: [target]. Detected profile: [profile line].
  Standard: [inlined ${CLAUDE_PLUGIN_ROOT}/backend/api-standard.md]
  Blueprint: [Blueprint A or B from ${CLAUDE_PLUGIN_ROOT}/backend/scaffold.md]
  Patterns file: [repo .autofeature/patterns.md, if present — its Canonical entries OVERRIDE
    anything you would infer from sampling existing files]
  Reuse pass found: [what already exists that this domain must import, not re-implement]
  Gate commands: typecheck=[…] test=[…] build=[…]

  Generate in dependency order: model → service → controller → route → mount → service unit tests
  → route tests. The service imports nothing HTTP-shaped. The controller holds no query and no
  business rule. Run the gates and report their real output."
})
```

Generate in dependency order — model → service → controller → route → mount → service tests → route tests. Independent domains may run in parallel (send the spawns in one message); a shared helper two domains both need is extracted **first**, in its own step, because that pass edits multiple files coherently.

Greenfield: get the spine green with its own trivial tests **before** the first domain slice. Do not scaffold six domains before running anything.
