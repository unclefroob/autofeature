---
status: CUSTOM
description: CEO / PM / flow-walker product review. Maps the product surface, fans out three product lenses in parallel via the Workflow tool, adversarially verifies broken-flow and gap claims against the real code, and synthesizes a prioritized gaps-&-flows report. Runs pre-build inside /autofeature and standalone via /autofeature:product-review.
---

# Feature Product Review (CEO / PM / Flow-Walker)

Looks at a product the way a **founder/CEO**, a **product manager**, and a careful **first-time
user** would — and finds **gaps** and **broken or incomplete flows** *before* engineering time is
spent. It answers: *is this the right thing to build, what's missing, and does the user journey
actually complete end-to-end?*

This is **not** an engineering code review. For correctness/security/tests, see
`feature-review.md` + `feature-review-checklist.md`. This pass is about **product fit and flow
completeness**, performed by the personas defined in `agents/product-strategist.md`.

The mechanism is the **Workflow tool** — deterministic multi-agent orchestration:

```
Map the product surface
   → fan out CEO + PM + flow-walker lenses in parallel
      → dedupe across lenses
         → adversarially verify high-severity gap/flow claims against the real code
            → synthesize a prioritized report + recommended next features
```

Findings severity (full rubric in `agents/product-strategist.md`):
- 🔴 **critical** — a core journey is broken/dead-ends, or the feature ships a half-capability
- 🟡 **high** — a clearly-expected capability is missing, or a secondary flow is broken
- 🟢 **medium** — a real rough edge (missing empty/error state, no confirmation, no off-switch)
- ⚪ **low** — polish or a strategic opportunity worth noting, not now

---

## Two modes

| Mode | When | What the lenses judge |
|------|------|-----------------------|
| `feature` | **Pre-build**, inside `/autofeature` (Step 4.5) — a feature is proposed but not yet coded | Does this feature, in the context of the existing product, make sense? What gaps does it leave? Does it complete the journey it touches? |
| `product` | **Standalone** `/autofeature:product-review` with no `feature:` arg | Audit the whole product as it exists today — find every gap and broken flow. |

Both modes use the **same workflow**; only the `mode` arg and the framing differ.

---

## Running the review

The script is shipped with the plugin at `workflow-scripts/product-review.js`. The commands that start it
(`skills/product-review/SKILL.md` and Step 4.5 of the autofeature pipeline, `skills/autofeature/steps/04-5-product-review.md`) call it by
path, so nothing is retyped:

```
Workflow({ scriptPath: "<plugin root>/workflow-scripts/product-review.js", args: { repo, mode, featureBrief, notes, siteUrl } })
```

**Inputs** (`args` is a JSON object, not a string):

| Input | Required | Meaning |
|-------|----------|---------|
| `repo` | yes | Repo root, the source of truth |
| `mode` | no | `"product"` (default, whole-product audit) or `"feature"` (pre-build) |
| `featureBrief` | feature mode, or `notes` | Path to `.autofeature/designs/[slug]-[date].md`, or `''` |
| `notes` | feature mode, or `featureBrief` | The user's own description of the feature; the Map agent reads it |
| `siteUrl` | no | Live deployment URL, or `''` |
| `title` | no | Name for the report header (defaults to the feature or the repo folder name) |

The script throws straight away if `repo` is missing, if `mode` is anything else, or if feature mode
has neither a brief nor notes.

**What it runs** (about 5 to 13 agents, all on Sonnet): one Map agent; the three lenses, each run by
the registered `autofeature:product-strategist` agent told which single lens to wear; up to 8
verifiers that try to refute the critical and high gap or broken-flow claims against the code; one
synthesis agent. Claims over the cap of 8 stay in the report marked `⚠not-auto-verified` and are
listed in `dropped.notAutoVerified`. A lens or verifier that fails is reported in `lost` and in the
report header, never skipped silently.

**What it returns:** `mode`, `mapped { surfaces, journeys }`, `refuted`, `capped`, `summary`,
`counts` (counted in code), `findings` (sorted critical to low, each with `verified`),
`recommendedNextFeatures`, `lost`, `dropped`, and `report`: the finished text in the format below.

The workflow runs in the background. **Do not** re-do the review yourself; save and print what it
returns.

---

## Report output

The script builds this text in code and returns it as `report`. Print it as it is (and, in `feature`
mode, append it to the Feature Brief under `## Product Review`):

```
=== Product Review: [project / feature name] ===
Mode:     [feature (pre-build) | product (whole-product audit)]
Mapped:   [N surfaces, M journeys]   Live URL: [SITE_URL or "not checked"]
Verified: [K high-severity claims checked against code, R refuted as false positives]

[summary — 2–4 sentences]

🔴 CRITICAL ([n])
  1. [title] — where: [locus] — fix: [recommendation]  ✓verified
🟡 HIGH ([n])
  1. [title] — where: [locus] — fix: [recommendation]  ⚠not-auto-verified
🟢 MEDIUM ([n])
  ...
⚪ LOW ([n])
  ...

Recommended next features:
  - [title] — [why]
  - ...
```

Each finding carries its `verified` status (`✓verified`, `⚠not-auto-verified`, or nothing for
medium/low). In `product` mode, save `report` to `.autofeature/product-review-[YYYY-MM-DD].md`.

---

## What happens with the findings

### Pre-build (`feature` mode, inside /autofeature — Step 4.5)

- **AUTOMATED:** Fold 🔴/🟡 in-scope gaps into the work (the planner in Step 5 reads the
  `## Product Review` section). Surface **only a User Challenge** when a finding means the feature
  as requested ships a broken core flow or a half-capability — i.e. building it as-asked would
  contradict the user's actual goal. Otherwise proceed; never silently expand scope.
- **CHECKPOINT:** Show the report, then print:
  > Product review found [C critical, H high] gaps/flow issues for this feature.

  Ask with `AskUserQuestion`, not a typed menu: a typed menu ends the turn and hands the run to the session's model. One question with these choices (the free-text "Other" answer is how the user revises the feature request):
  - **Proceed as planned** — log the gaps as fast-follows
  - **Expand the scope** — close the 🔴/🟡 in-scope gaps before building
  - **Abort** — stop the run here

### Standalone (`product` mode) — Report + offer to fix

After the report, offer (mirrors `/autofeature:seo`). Print this first:

```
Found [N] product issues ([C] critical, [H] high).
```

Then ask with `AskUserQuestion` (same reason as above), one question with these choices:

- **Build the top fixes** — spin the highest-value gaps into `/autofeature` runs
- **Fix one gap** — pick from the numbered list
- **Create Trello cards** — one card per significant gap
- **Report only** — no changes

- **Build the top fixes / Fix one gap:** For each chosen gap, hand its `recommendation` (and `recommendedNextFeatures` entry)
  to the autofeature pipeline as a feature request. **Append `[skip-product-review]`** to that
  request so the pre-build review (Step 4.5) doesn't recurse on a fix it just generated. Run
  sequentially (one feature at a time) unless the user asks to batch.
- **Create Trello cards:** Ask which list (`mcp__trello__get_lists`), then one `mcp__trello__add_card_to_list` per
  gap — title = the gap, description = where + recommendation + severity, footer links the saved
  report.
- **Report only:** Print the report path and exit.

---

## Guardrails

- **Codebase is the source of truth.** Every finding must be grounded in a file/route/screen. The
  Verify phase exists to kill plausible-but-wrong claims — trust its `refuted` verdicts.
- **Don't re-run on your own fixes.** A `[skip-product-review]` marker in the feature request means
  the pre-build step is skipped (prevents recursion when fixing a gap this review found).
- **This is product, not engineering.** Don't duplicate `feature-review.md`. If a finding is really
  a bug/security issue, note it and let the pre-ship review own it.
- **No silent caps.** If more than 8 high-severity claims exist, the report flags the unverified
  remainder as `⚠not-auto-verified` rather than hiding them, and the result lists them in
  `dropped.notAutoVerified`.
