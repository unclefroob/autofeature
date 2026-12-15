---
name: market-review
description: |
  Market & fundability review — is it useful, is there a gap in the market, and can you get funding? Frames the product/idea, runs a market analyst + a competitive-gap analyst + a VC analyst in parallel with live cited web research, stress-tests the thesis with an adversarial bear-case analyst, and synthesizes a managing-partner investment memo (TAM/SAM/SOM, competitive map, fundability verdict with stage/check/valuation, risks, next steps, investor one-pager).
  Decision-support, not financial advice or a funding guarantee.
  Invoke as:
    /autofeature:market-review <product or idea>
    /autofeature:market-review            → reviews the product/idea under discussion (or the current repo)
    /autofeature:market-review offline: <idea>  → skip web research (numbers flagged unsourced)
model: sonnet
allowed-tools:
  - Bash
  - Read
  - Write
  - Grep
  - Glob
  - AskUserQuestion
  - WebSearch
  - WebFetch
  - Agent
  - Workflow
---

**Models.** Every agent this command spawns names its model and passes `run_in_background: false`, per `${CLAUDE_PLUGIN_ROOT}/orchestrator/model-tiers.md`. Fable is used only when the request says `model: fable`. If your environment says you are running on a Fable model, say once: "This session is on Fable, so the orchestration follows Fable after this turn. Agents stay on Sonnet and Opus." Then carry on.

# AutoFeature Market Review — Useful? Market Gap? Fundable?

An outside-in review of a product or idea: not its code, but whether it should exist as a business
and whether it can raise money. Runs four analysts (market demand + sizing, competitive gap, VC
fundability, and an adversarial bear case) over **live, cited web research**, and returns an
investment memo with a clear verdict.

For internal product quality use `/autofeature:product-review`; for a single feature's build advice
use `/autofeature:feature-review`. This command is the business/market lens.

## Plugin files

The plugin's files are in `${CLAUDE_PLUGIN_ROOT}`. That path is filled in when this command loads, so
nothing has to be run to find it. A file read from that folder may still call it `$AUTOFEATURE_HOME`, or
show an unfilled `CLAUDE_PLUGIN_ROOT` placeholder. Both mean the path above. Neither is a shell
variable, so write the path out in any shell command that needs it.


---

## Step 1: Capture what's being reviewed

Determine the **product/idea under review** as `IDEA`, from:
- the text after `/autofeature:market-review`, if any,
- the **recent conversation** (what the user has been describing), and
- if `pwd` is a real project, the repo itself (the workflow's Frame phase reads the README/landing
  to ground it — you don't need to scan in main context).

Also capture as `NOTES` anything the user stated about **stage, traction, or constraints** (e.g.
"pre-revenue", "500 signups", "bootstrapped, want a seed round", target geography).

- If there's genuinely nothing to review (no args, no relevant conversation, not a product repo),
  ask one short question: *"What product or idea should I run the market review on?"* and stop.
- Echo what you're reviewing so the user can correct:
  > Market review: **[IDEA]** — [one-line]. Running market + competitive + VC + bear-case analysis…

**Web research mode:** default **on**. If the args contain `offline:` (or the user says "no web /
don't search"), set `webResearch = false` — the memo will flag all figures as unsourced.

---

## Step 2: Run the market-review workflow

Call the shipped script by path. Pass `args` as a JSON object, not a string:

```
Workflow({
  scriptPath: "${CLAUDE_PLUGIN_ROOT}/workflow-scripts/market-review.js",
  args: {
    repo:        "<pwd>",
    idea:        "<IDEA>",
    notes:       "<NOTES or ''>",
    webResearch: true | false,
    maxVerify:   6            // optional, clamped to 1-12: how many cited URLs the Verify phase re-fetches
  }
})
```

Inputs, phases and the returned fields are described in
`${CLAUDE_PLUGIN_ROOT}/adapted/market-review.md`.

The workflow frames the idea, runs the three analysts in parallel (each citing sources), runs the
bear-case stress test, **re-fetches the cited URLs to confirm they actually support their figures**
(Verify phase — funding comps first, web only), and returns a synthesized investment memo.

Before invoking, give a one-line **cost preview** so the run isn't a surprise:
> Running ~6 agents + live web research + a short citation-verify pass — a few minutes. (`offline:` skips the web.)

Do **not** redo the research yourself.

---

## Step 3: Render the memo

The returned `report` is the finished memo, built in code in the **Report output — Investment Memo**
format of `market-review.md`. Save it as it is (it includes the sources appendix) to
`.autofeature/market-review-[YYYY-MM-DD].md`, then print it.

It already carries the **citation trust signal** (`Sources cited: N · Re-verified: X ✓ / Y ⚠ / Z ✗`
in the header, inline `[verified ✓]` / `[unverified ⚠]` / `[stale]` / `[not re-checked]` tags on
comps and sources) and the closing caveat that this is decision-support, not financial advice or a
guarantee of funding. Do not edit those out.

Then ask with `AskUserQuestion`, not a typed menu: a typed menu ends the turn and hands the run to the session's model. One question, three choices:

- **Pressure-test one claim**: re-run one analyst on that number or claim.
- **Turn gaps into a build plan**: hand off to `/autofeature:feature-review` or `/autofeature`.
- **Save and finish**: print the saved memo path and stop.

- **Pressure-test one claim:** re-invoke the workflow's relevant analyst (or a focused web check) on the one claim.
- **Turn gaps into a build plan:** distill the most promising direction into a feature request and hand to
  `/autofeature:feature-review` (should we / how) or `/autofeature` (build it).
- **Save and finish:** print the saved memo path and exit.

This command never branches, writes product code, contacts investors, or ships — it researches and advises.

---

## File Reference

| File | Purpose |
|------|---------|
| `workflow-scripts/market-review.js` | The Workflow script (frame → market ∥ gap ∥ VC → bear case → verify → synthesize), run by path |
| `adapted/market-review.md` | Methodology: inputs, phases, returned fields, memo format |
| `agents/market-analyst.md` | Usefulness & demand + market sizing (TAM/SAM/SOM) |
| `agents/market-gap-analyst.md` | Competitive landscape + white space + defensibility |
| `agents/vc-analyst.md` | Fundability — venture-scale, comps, stage/check verdict |
| `agents/bear-case-analyst.md` | Adversarial skeptic — why it fails, stress-tests the numbers |
