---
name: review
description: |
  One entry point for the autofeature review lenses, dispatching on the first token: product [path], feature <desc>, market <idea>, scope <desc>.
  Use it when you want a review and have not picked the lens. With no mode it asks which one. Each mode runs the same workflow as the matching standalone command.
model: sonnet
argument-hint: "[product [path] | feature <desc> | market <idea> | scope <desc>]"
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
  - mcp__trello__getLists
  - mcp__trello__add_card_to_list
  - mcp__trello__addCard
---

**Models.** Every agent this command spawns names its model and passes `run_in_background: false`, per `${CLAUDE_PLUGIN_ROOT}/orchestrator/model-tiers.md`. Fable is used only when the user asks for it (`model: fable`, plain words such as "use fable", or `agents-model: fable` in their owner file). If your environment says you are running on a Fable model, say once: "This session is on Fable, so the orchestration follows Fable after this turn. Agents stay on Sonnet and Opus." Then carry on.

# AutoFeature Review — unified entry point

The four review lenses behind one command, so the product reads as **one builder with review modes**
rather than four co-equal commands. Pure router: it dispatches to the existing command/methodology
for the chosen mode — nothing is reimplemented, and the standalone commands still work unchanged.

## Plugin files

The plugin's files are in `${CLAUDE_PLUGIN_ROOT}`. That path is filled in when this command loads, so
nothing has to be run to find it. A file read from that folder may still call it `$AUTOFEATURE_HOME`, or
show an unfilled `CLAUDE_PLUGIN_ROOT` placeholder. Both mean the path above. Neither is a shell
variable, so write the path out in any shell command that needs it.


**`--steps`.** If the arguments are exactly `--steps`, print this command's step headings, one per
line, and stop. Read nothing else and run nothing.

## Step 1: Parse the mode

The **first whitespace token** after `/autofeature:review` is `MODE`; everything after it is `REST`
(the arguments for that lens).

| MODE | Lens | Runs |
|------|------|------|
| `product` | Whole-product gaps & broken flows | `skills/product-review/SKILL.md` (audit mode) |
| `feature` | Opinion + build advice for one feature | `skills/feature-review/SKILL.md` |
| `market` | Market demand, competitive gap & VC fundability | `skills/market-review/SKILL.md` |
| `scope` | Scope-tier classification only | `skills/scope/SKILL.md` |

- If `MODE` is missing or not one of the four, **ask which lens** (list the four with one-line
  descriptions) and **stop** — do not guess.
- Accept obvious synonyms: `prod`→product, `feat`→feature, `mkt`/`funding`→market.

## Step 2: Dispatch

Start the chosen lens with the Skill tool: `Skill({ skill: "autofeature:<mode>-review", args: REST })` (or `autofeature:scope` for `scope`), treating `REST` as that command's arguments. For example:
- `/autofeature:review market an AI tool for SMB ops` → start the `autofeature:market-review` skill with idea = "an AI tool for SMB ops".
- `/autofeature:review feature` (no REST) → start the `autofeature:feature-review` skill, which captures the feature from
  conversation context (and STOPs to ask if none is found).
- `/autofeature:review product ./packages/api` → start the `autofeature:product-review` skill in audit mode scoped to that path.

This command adds no behavior of its own beyond routing. To change a lens, edit its command +
methodology, not this file.

## Relationship to the standalone commands

`/autofeature:product-review`, `:feature-review`, `:market-review`, and `:scope` remain available and
behave identically — this is a convenience surface and the single discoverable name. (Roadmap: once
`/autofeature:review` is the documented path, the four standalones can become thin aliases to it.)
