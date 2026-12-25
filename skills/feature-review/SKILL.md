---
name: feature-review
description: |
  Focused review of the ONE feature you're talking about, not the whole product. Gives an opinion (is it worth building? what's the sharpest/MVP version?) plus engineering build advice, ending with a ready-to-run /autofeature prompt.
  Use it before building one feature. For a whole-product gap/flow audit use /autofeature:product-review instead.
model: sonnet
argument-hint: "[<feature description>]"
allowed-tools:
  - Bash
  - Read
  - Grep
  - Glob
  - Workflow
  - AskUserQuestion
---

**Models.** Every agent this command spawns names its model and passes `run_in_background: false`, per `${CLAUDE_PLUGIN_ROOT}/orchestrator/model-tiers.md`. Fable is used only when the user asks for it (`model: fable`, plain words such as "use fable", or `agents-model: fable` in their owner file). If your environment says you are running on a Fable model, say once: "This session is on Fable, so the orchestration follows Fable after this turn. Agents stay on Sonnet and Opus." Then carry on.

# AutoFeature Feature Review — Opinion + Build Advice

A scoped, advisory review of a single feature: *should we build this, and how?* It reviews **only
the feature you're describing**, reuses your codebase's patterns, and hands back an opinionated
recommendation you can act on (or run straight through `/autofeature`).

This is **not** the whole-product audit — for gaps & broken flows across the product, use
`/autofeature:product-review`. This is **not** the pre-ship code review either. It's design advice,
before you build.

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


---

**`--steps`.** If the arguments are exactly `--steps`, print this command's step headings, one per
line, and stop. Read nothing else and run nothing.

## Step 1: Capture the feature from context

The feature is **what the user is talking about** — not just a literal argument. Distill a single
clear `FEATURE` string from:
- the text after `/autofeature:feature-review`, if any, **and**
- the **recent conversation** (the feature the user has been describing).

Also capture any **constraints/goals** the user stated (deadline, must-reuse-X, "keep it small",
target users) as `NOTES`.

- If both the argument and the conversation are empty/ambiguous about which feature, ask **one**
  short clarifying question: *"Which feature should I review — [best guess]?"* — and **STOP**. Do
  **not** invoke the Workflow tool until a concrete feature is resolved; running it on an empty or
  `undefined` feature spends agents and emits generic advice dressed as scoped advice, which is worse
  than asking. (The workflow throws straight away on a missing feature, but the command must not rely on it.)
- Briefly echo what you're reviewing so the user can correct course:
  > Reviewing: **[FEATURE]** — [one-line restatement]. Running a focused product + build review…

---

## Step 2: Light project check (optional)

If `pwd` is a git repo, the workflow's Scan phase will read the relevant code itself — you do **not**
need to grep/glob in main context. If `pwd` is not a repo (pure greenfield idea), note that the
advice will be stack-general, and continue.

The repo and stack are already under "Where things stand" in the main file. Run the checks above only if that block is missing or out of date.

---

## Step 3: Run the feature-review workflow

Call the shipped script by path. Pass `args` as a JSON object, not a string:

```
Workflow({
  scriptPath: "${CLAUDE_PLUGIN_ROOT}/workflow-scripts/feature-review.js",
  args: {
    repo:    "<pwd>",
    feature: "<FEATURE>",
    notes:   "<NOTES or ''>"
  }
})
```

Inputs, phases and the returned fields are described in
`${CLAUDE_PLUGIN_ROOT}/adapted/feature-advice.md`.

The workflow scans only the relevant code, runs a product advisor + a build advisor in parallel, and
returns one synthesized recommendation. Do **not** redo the analysis yourself — relay what it
returns.

---

## Step 4: Render the recommendation

Print the returned `report` as it is. The script builds it in code in the **Report output** format
of `feature-advice.md`: the **Opinion** first, then the recommended approach, scope split (MVP /
fast-follow / cut), build plan, risks, and open questions.

Then offer the natural next step:

- If `readyToBuild` is **true**:
  > Ready to build. Want me to run it?
  > `/autofeature [suggestedAutofeaturePrompt]`
- If `readyToBuild` is **false**:
  > A couple of decisions first (above). Answer those and I'll either re-review or build it.

This command never branches, writes code, or ships — it only advises. Building is `/autofeature`'s job.

---

## File Reference

| File | Purpose |
|------|---------|
| `workflow-scripts/feature-review.js` | The Workflow script (scan → product advisor ∥ build advisor → synthesize), run by path |
| `adapted/feature-advice.md` | The methodology: inputs, phases, returned fields, report format |

| Want instead… | Use |
|---------------|-----|
| A whole-product gap/flow audit | `/autofeature:product-review` |
| Just the scope tier of this feature | `/autofeature:scope` |
| To actually build it | `/autofeature [mode:] <feature>` |
