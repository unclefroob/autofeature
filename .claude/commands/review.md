---
name: review
description: |
  One entry point for the autofeature review lenses — dispatches on the first token:
    /autofeature:review product [path]   → whole-product gaps & broken flows (CEO / PM / flow-walker)
    /autofeature:review feature <desc>   → opinion + build advice for one feature
    /autofeature:review market <idea>    → market demand, competitive gap & VC fundability
    /autofeature:review scope <desc>     → scope-tier classification (micro|single-layer|cross-stack|cross-repo)
  With no mode, it asks which lens. Each mode runs the exact same workflow as the matching standalone command.
model: sonnet
allowed-tools:
  - Bash
  - Read
  - Write
  - Edit
  - Grep
  - Glob
  - AskUserQuestion
  - WebSearch
  - WebFetch
  - Agent
  - Workflow
  - Skill
  - TaskCreate
  - TaskUpdate
  - mcp__trello__get_lists
  - mcp__trello__add_card_to_list
---

**Models.** Every agent this command spawns names its model and passes `run_in_background: false`, per `${CLAUDE_PLUGIN_ROOT}/orchestrator/model-tiers.md`. Fable is used only when the request says `model: fable`. If your environment says you are running on a Fable model, say once: "This session is on Fable, so the orchestration follows Fable after this turn. Agents stay on Sonnet and Opus." Then carry on.

# AutoFeature Review — unified entry point

The four review lenses behind one command, so the product reads as **one builder with review modes**
rather than four co-equal commands. Pure router: it dispatches to the existing command/methodology
for the chosen mode — nothing is reimplemented, and the standalone commands still work unchanged.

## Plugin files

The plugin's files are in `${CLAUDE_PLUGIN_ROOT}`. That path is filled in when this command loads, so
nothing has to be run to find it. A file read from that folder may still call it `$AUTOFEATURE_HOME`, or
show an unfilled `CLAUDE_PLUGIN_ROOT` placeholder. Both mean the path above. Neither is a shell
variable, so write the path out in any shell command that needs it.


## Step 1: Parse the mode

The **first whitespace token** after `/autofeature:review` is `MODE`; everything after it is `REST`
(the arguments for that lens).

| MODE | Lens | Runs |
|------|------|------|
| `product` | Whole-product gaps & broken flows | `.claude/commands/product-review.md` (audit mode) |
| `feature` | Opinion + build advice for one feature | `.claude/commands/feature-review.md` |
| `market` | Market demand, competitive gap & VC fundability | `.claude/commands/market-review.md` |
| `scope` | Scope-tier classification only | `.claude/commands/scope.md` |

- If `MODE` is missing or not one of the four, **ask which lens** (list the four with one-line
  descriptions) and **stop** — do not guess.
- Accept obvious synonyms: `prod`→product, `feat`→feature, `mkt`/`funding`→market.

## Step 2: Dispatch

Read `${CLAUDE_PLUGIN_ROOT}/.claude/commands/<mode>-review.md` (or `scope.md` for `scope`) and follow it
exactly, treating `REST` as that command's arguments. For example:
- `/autofeature:review market an AI tool for SMB ops` → run `market-review.md` with idea = "an AI tool for SMB ops".
- `/autofeature:review feature` (no REST) → run `feature-review.md`, which captures the feature from
  conversation context (and STOPs to ask if none is found).
- `/autofeature:review product ./packages/api` → run `product-review.md` audit scoped to that path.

This command adds no behavior of its own beyond routing. To change a lens, edit its command +
methodology, not this file.

## Relationship to the standalone commands

`/autofeature:product-review`, `:feature-review`, `:market-review`, and `:scope` remain available and
behave identically — this is a convenience surface and the single discoverable name. (Roadmap: once
`/autofeature:review` is the documented path, the four standalones can become thin aliases to it.)
