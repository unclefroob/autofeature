---
name: product-review
description: |
  CEO / PM / flow-walker product review: finds gaps and broken or incomplete flows, checking every high-severity claim against the real code. Uses the Workflow tool to map the product, fan out three lenses in parallel and synthesize a prioritized report.
  Audit mode (default) audits the current repo. Fix mode spins the top gaps into autofeature runs.
model: sonnet
argument-hint: "[url: <url>] [feature: <desc>] [fix: <gap>]"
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

# AutoFeature Product Review — Find Gaps & Broken Flows

Runs the product-review workflow on its own — no branch, no implementation (unless you opt into a
fix). A founder/CEO lens, a PM lens, and a flow-walker lens look at the product, then a verification
pass checks every high-severity claim against the actual code so you get **real** gaps, not guesses.

This is **product** review, not engineering review. For correctness/security/tests use the pre-ship
review inside `/autofeature`. To review just **one feature** you're considering (an opinion + how to
build it) rather than the whole product, use `/autofeature:feature-review`.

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

## Step 1: Parse arguments and select mode

Arguments = everything after `/autofeature:product-review` in the user's message.

**Mode detection:**
- Contains `fix:` → **FIX MODE** — extract the gap description after `fix:` as `FIX_REQUEST`; skip to Step 5.
- Contains `feature:` → **FEATURE MODE** — extract the description after `feature:` as `FEATURE_DESC`; set workflow `mode = "feature"`.
- Otherwise → **AUDIT MODE** — set workflow `mode = "product"`.
- Contains `url:` → extract the URL as `SITE_URL` (works with audit or feature mode).

---

## Step 2: Feature inputs (feature mode only)

The workflow's Map phase reads the repo itself, so there is no scan here.

The repo and stack are already under "Where things stand" in the main file. Run the checks yourself only if that block is missing or out of date.

In `feature` mode, set `NOTES = FEATURE_DESC` (the feature in the user's words, plus anything they
said about it in the conversation). If a Feature Brief already exists for it, pass its path as
`featureBrief`; otherwise pass `featureBrief: ""` and the Map agent works from `notes`.

In audit mode, `notes` is `""` unless the user gave context worth passing on.

---

## Step 3: Run the product-review workflow

Call the shipped script by path. Pass `args` as a JSON object, not a string:

```
Workflow({
  scriptPath: "${CLAUDE_PLUGIN_ROOT}/workflow-scripts/product-review.js",
  args: {
    repo:         "<pwd>",
    mode:         "product" | "feature",
    featureBrief: "<brief path or ''>",
    notes:        "<NOTES or ''>",
    siteUrl:      "<SITE_URL or ''>"
  }
})
```

Inputs, phases and the returned fields are described in
`${CLAUDE_PLUGIN_ROOT}/adapted/feature-product-review.md`. The workflow runs in the background and
returns a structured synthesis plus a finished `report`. Do **not** re-run the analysis yourself.

---

## Step 4: Render the report

Print the returned `report` as it is. In `product` mode, save it to
`.autofeature/product-review-[YYYY-MM-DD].md`.

First settle what happens next by `${CLAUDE_PLUGIN_ROOT}/orchestrator/decisions.md` section 3. A request
that asked for a report only, or that was a question, stops at the report. A request that said to fix,
or an owner file with `after-audit: fix`, goes straight to **Fix everything found** without asking.

Otherwise offer next steps. Print this lead-in first, with the numbers from the returned `counts`:

```
Found [N] product issues ([C] critical, [H] high).
```

Then ask with `AskUserQuestion`, not a typed menu: a typed menu ends the turn and hands the run to the session's model. One question, four choices:

- **Fix everything found** (recommended): every gap that code can close, worst first.
- **Fix one gap**: pick a gap from the numbered list.
- **Create Trello cards**: one card per significant gap.
- **Report only**: no changes.

- **Fix everything found / Fix one gap:** set `FIX_REQUEST` from the finding(s)' `recommendation` and proceed to Step 5. A gap that needs a product choice takes the recommended choice, listed under Assumptions.
- **Create Trello cards:** ask which list (`mcp__trello__get_lists`), then `mcp__trello__add_card_to_list` per gap
  (title = gap, body = where + recommendation + severity, footer links the saved report). Exit.
- **Report only:** print the report path and exit.

---

## Step 5 (FIX MODE): Build the fix via the autofeature pipeline

Hand `FIX_REQUEST` to the full autofeature pipeline
(`${CLAUDE_PLUGIN_ROOT}/skills/autofeature/SKILL.md`):

Its step files are in `${CLAUDE_PLUGIN_ROOT}/skills/autofeature/steps/`. Read each as that step starts. An unfilled `CLAUDE_SKILL_DIR` placeholder in those files means that folder.

- **Append `[skip-product-review]`** to the feature request so the pre-build product review
  (Step 4.5 of the autofeature pipeline, `skills/autofeature/steps/04-5-product-review.md`) does **not** recurse on a fix this review just generated.
- If a saved product-review report exists, pass its path so the Feature Brief can reference it under
  `## Product Review`.
- Several gaps go into **one run on one branch**, split into commits, so there is one pull request and one
  release question. Split them into separate runs only when they land in different repos that do not
  depend on each other, or when one is large enough to be a feature of its own. Say which was done.
- This review read the code. It did not use the app. The run's Step 8f does, as every kind of user, and
  what it finds is fixed in the same run.

Everything else (scope gate, planning, implement, test, review, ship) runs exactly as standard
`/autofeature`.

---

## File Reference

| File | Purpose |
|------|---------|
| `workflow-scripts/product-review.js` | The Workflow script (map → CEO/PM/flow-walker lenses → verify → synthesize), run by path |
| `adapted/feature-product-review.md` | The methodology: inputs, phases, returned fields, report format |
| `agents/product-strategist.md` | The reviewer personas — what the CEO, PM, and flow-walker lenses each own, severity rubric, output contract |

This command never branches or ships on its own. It only builds when the request, the owner file or your answer in Step 4 says to fix.
