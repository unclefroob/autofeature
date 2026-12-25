---
name: cross-repo-detect
purpose: Find sibling repos that should be coordinated with the current one
status: CUSTOM
---

# Cross-Repo Detection

The orchestrator runs this **in Step 4**, after the scope gate (Step 3) has classified the feature, when the feature looks like it might span repos, or always when in a repo with a recognizable suffix.

## Why

The user typically organizes paired projects under `~/dev/`:
- `<base>-api` — Express + Mongo backend
- `<base>-mobile` — React Native
- `<base>-app` — React Native (alternate naming)
- `<base>-desktop` — likely Electron or a web app
- `<base>-cms` — admin frontend
- `<base>-website` — marketing or public site

A feature like "add user profile photo upload" almost always touches the API + at least one frontend. Detecting siblings up front lets us coordinate branches and run `api-contract-broker`.

## Algorithm

The plugin's detection script does this. Do not work it out by hand.

```bash
af-detect --field siblings
```

When the project file has a `siblings:` line, those are the siblings and nothing is guessed. Otherwise it strips the role suffix from the repo's folder name (one at a time, so `foo-mobile-ios` also
finds `foo-api`), lists the folders beside it (and in the user's repo folders, from the Repos folder setting or the owner file) that share the stem and are git repos, leaves out
the current repo, and prints one line each: name, stack, path, current branch, and whether it has
uncommitted changes. When nothing shares the stem it says so, and there are no siblings to
coordinate.

## Output

```markdown
## Sibling Repos Detected

**Current repo:** `[name]` ([role])
**Base name:** `[base]`

**Siblings:**
| Repo | Role | Path | Current branch | Dirty? |
|------|------|------|----------------|--------|
| foo-mobile | mobile | ~/dev/foo-mobile | main | clean |
| foo-desktop | desktop | ~/dev/foo-desktop | feature/old-thing | DIRTY |
| foo-cms | cms | ~/dev/foo-cms | main | clean |
```

## Coordination prompt

If siblings are found, ask the user (CHECKPOINT) or apply heuristic (AUTOMATED). Ask with `AskUserQuestion`, not a typed menu: a typed menu ends the turn and hands the run to the session's model. Print this first:

> Siblings detected: **[list]**
>
> The feature description suggests changes in: [auto-inferred list — e.g. "api + mobile"]

Then one question with these choices (the free-text "Other" answer is how the user picks which siblings to include):

- **Coordinate all siblings** — create matching `feature/[slug]` branches in each, run api-contract-broker, ship coordinated PRs
- **Just this repo** — the user handles siblings separately

In AUTOMATED mode, default behavior:
- If feature description names a sibling explicitly ("update mobile too", "and the desktop") → include it
- If feature is in `*-api` and the words "endpoint", "API", "backend" suggest backend-only → DON'T auto-pull frontends in (user can re-run autofeature in mobile separately)
- If feature is in `*-api` and the words involve UI ("user can see", "screen for", "page for") → pull the frontends in
- When unclear, pull in the frontends. Uncommitted work in one is handled as Step 6 says

## Safety rules

- **Never touch a sibling's checkout.** The build happens in a working copy of its own (Step 6), so unfinished work there stays as it is. It is listed in the report. Stop only when the feature has to change one of those same files.
- **Never check out a sibling's branch silently.** Always create a fresh `feature/[slug]` from the sibling's base branch (`af-detect --field base <sibling path>`).
- **One ship at a time.** When shipping coordinated PRs, ship the API first, confirm its pull request checks pass if it has any (Step 10b of the autofeature pipeline, `skills/autofeature/steps/10-ship.md`, says how to wait, with a deadline; many repos have none), then mobile/desktop. Order matters because frontend depends on the API being deployed.

## Files emitted into the run state

For coordinated runs, write to `.autofeature/coordination.md` in the primary repo:

```markdown
## Coordinated Run

**Primary repo:** [name]
**Sibling repos:** [list with paths]
**Branch in all:** feature/[slug]
**Ship order:** api → cms → website → mobile → desktop

**Per-repo status:**
- [repo]: [phase — pending | designed | implemented | tested | shipped]
```

The orchestrator updates this after each phase per repo so a resume picks up correctly.
