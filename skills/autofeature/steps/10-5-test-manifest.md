## Step 10.5: Emit Test Manifest

Document exactly what this run built, so it can be acceptance-tested later (by `/autofeature:test`, or
by hand). This is part of the ship phase — **no separate pipeline Task** (folded under Task 10, so it
does not collide with `fullrun.md`'s added Task 11 / Deploy).

**Skip only for `micro` tier** — unless the micro change is user-facing, in which case still emit a
short manifest.

Read `${CLAUDE_PLUGIN_ROOT}/adapted/feature-test-manifest.md` and write
`.autofeature/tests/[slug]-[date].md` from material **already gathered in this run** — do not start a
fresh investigation:

- Feature name, slug, scope tier, platforms (STACK), branch, PR URL → from the Feature Brief + Step 10.
- **Surfaces built** (web routes / API endpoints / mobile screens) → from
  `git diff --stat origin/[base]...HEAD` and the architect `## *Plan*` sections of the brief.
- **Acceptance flows (AF-N)** → expand the brief's golden path + the plan's **shadow paths / error
  map** (nil / empty / invalid / unauthorized) into full flows with preconditions + expected results.
  The PR "Manual test steps" are the seed — make each a complete, observable flow.
- **Setup** + **Out of scope** → from the brief's auth/seed/feature-flag needs and anything the plan
  deferred to fast-follow / cut.

**Started from an Ardour handoff?** The flows in the pack's `acceptance.md` are the spine, and each
acceptance flow keeps its AC number (`AF-3 (AC-4)`). A check marked `[not by app use]` goes under
"Out of scope" with who checks it. A check left out because its question is open is listed there
too, with the Q number.

For cross-repo runs, emit one manifest per repo touched (or one manifest with a Surfaces block per
repo), matching the split in `.autofeature/coordination.md`.

Then link it from the PR body — add to the "Manual test steps" section:
> Test Manifest: `.autofeature/tests/[slug]-[date].md` — run `/autofeature:test` to drive these flows.
