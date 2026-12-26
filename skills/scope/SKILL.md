---
name: scope
description: |
  Classify a feature's scope tier without running the full pipeline. Runs only the scope-gate step: micro | single-layer | cross-stack | cross-repo.
  Use it to preview how /autofeature would size a feature, decide how many specialists a change needs, or sanity-check before a full run. Also answers a sizing request from the Ardour plugin, row by row.
model: sonnet
argument-hint: "<feature description | path to an Ardour sizing-request.md>"
allowed-tools:
  - Bash
  - Read
  - Grep
  - Glob
  - Agent
  - AskUserQuestion
---

**Models.** Every agent this command spawns names its model and passes `run_in_background: false`, per `${CLAUDE_PLUGIN_ROOT}/orchestrator/model-tiers.md`. Fable is used only when the user asks for it (`model: fable`, plain words such as "use fable", or `agents-model: fable` in their owner file). If your environment says you are running on a Fable model, say once: "This session is on Fable, so the orchestration follows Fable after this turn. Agents stay on Sonnet and Opus." Then carry on.

# AutoFeature — Scope Gate (standalone)

Runs the classification step of the autofeature pipeline on its own. No branch, no
implementation, no ship — just a scope tier and the fan-out it implies.

## Plugin files

The plugin's files are in `${CLAUDE_PLUGIN_ROOT}`. That path is filled in when this command loads, so
nothing has to be run to find it. A file read from that folder may still call it `$AUTOFEATURE_HOME`, or
show an unfilled `CLAUDE_PLUGIN_ROOT` placeholder. Both mean the path above. Neither is a shell
variable, so write the path out in any shell command that needs it.

## Where things stand

Collected as this command loaded, for the folder it was started in. If the target repo is a
different folder, or something has changed since, run `af-context build <folder>` again and trust
that instead.

```!
af-context build 2>/dev/null || echo "(af-context did not run. Collect these facts in the first step.)"
```

## Settings

Set per user with `/plugin configure autofeature`. A value that still shows as a `${user_config...}`
placeholder has not been set: use the fallback beside it. Refer to these by name in the steps and
never paste a placeholder into a shell command.

| Setting | Value | Fallback when unset |
|---------|-------|---------------------|
| Repos folder | `${user_config.repos_folder}` | the folder that holds the current repo, then `~/dev` |
| Ardour workspace | `${user_config.ardour_workspace}` | ask once, when a request names an Ardour file that can't be found |

**`--steps`.** If the arguments are exactly `--steps`, print this command's step headings, one per
line, and stop. Read nothing else and run nothing.

## Step 1: Parse input

`FEATURE_REQUEST` = everything after `/autofeature:scope` in the user's message.

If empty, ask the user for a one-line feature description and stop until they answer.

**An Ardour sizing request.** If the input is a path ending in `sizing-request.md`, a file that
starts `# Size wanted —`, or an Ardour feature folder that holds one, this is the design and
requirements team asking how big each part of a feature is. Read
`${CLAUDE_PLUGIN_ROOT}/orchestrator/ardour-pack.md` sections 1 and 4 and follow section 4 in place
of Steps 2 to 4 below: size each row in the unit asked, name the risks, answer its three closing
questions, and print the reply for a developer to confirm. Nothing is written to the Ardour
folder, and no price or date is given.

## Step 2: Light context scan (optional, for accuracy)

The stack and sibling repos are already under "Where things stand" in the main file. Run the detection script below only if that block is missing or out of date.

The scope gate classifies better with a little repo context. If the current directory is a git
repo, run the detection script. It is one call, and no agent is needed for this:

```bash
af-detect
```

Use three things from its output: the stack (which layers this repo has), whether it uses
mongoose (a data model lives here), and the sibling repos (a `*-api`, `*-mobile` or `*-desktop`
family means the cross-repo tier is possible). Which of those layers the feature touches is
read from the request text. Do not grep or glob for it.

If pwd is not a git repo, skip the scan and classify from the request text alone — note
in the output that classification is request-only (lower confidence).

## Step 3: Classify

Read and follow `${CLAUDE_PLUGIN_ROOT}/orchestrator/scope-gate.md`. Apply its classification
table and heuristics to `FEATURE_REQUEST` plus any context from Step 2.

For the `cross-repo` tier, you may read `${CLAUDE_PLUGIN_ROOT}/orchestrator/cross-repo-detect.md`
to confirm siblings actually exist — but do not create branches or modify anything.

## Step 4: Output

Print the scope analysis directly to the user (do not write a Feature Brief — this is a
standalone preview):

```
=== Scope Classification ===
Feature:    [FEATURE_REQUEST]
Tier:       [micro | single-layer | cross-stack | cross-repo]
Confidence: [high | medium | request-only]

Reasoning:  [1-2 sentences — what triggered this tier]

Would spawn:
  - [specialist agents — or "none (linear flow in main context)" for micro]

Would invoke skills:
  - [Plan, Explore, security-review, simplify, frontend-design, as applicable]

Cross-repo siblings: [list, or "n/a"]
```

Then offer the natural next step:

> Run it? `/autofeature [mode:] [FEATURE_REQUEST]` to build this end-to-end,
> or bump the tier up/down if this sizing looks off.

This command never branches, implements, or ships. It is read-only.
