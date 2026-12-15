---
status: CUSTOM
description: Market & fundability review. A Workflow frames the product/idea into a venture brief, runs three analysts in parallel (market demand + sizing, competitive gap, VC fundability) with cited live web research, stress-tests the thesis with an adversarial bear-case analyst, and synthesizes a managing-partner investment memo. Answers is-it-useful, where-are-the-market-gaps, and can-I-get-funding.
---

# Market Review (Useful? Market Gap? Fundable?)

Evaluates a product or idea from the **outside in** — not its code quality, but whether it should
exist as a business and whether it can raise money. Three questions:

1. **Is it useful?** — real, acute problem; who has it; demand; market size.
2. **Is there a gap in the market?** — competitors, substitutes, white space, defensibility, why-now.
3. **Can I get funding?** — venture-scale?, comparable raises, what a partner asks, fundable verdict.

The mechanism is a **Workflow** with **live, cited web research** and an **adversarial bear case**:

```
Frame the idea into a venture brief
  → market analyst ∥ market-gap analyst ∥ VC analyst   (parallel, each cites sources)
    → bear-case analyst stress-tests the thesis & numbers
      → managing-partner synthesis → investment memo + verdict
```

Personas live in `agents/`: `market-analyst.md`, `market-gap-analyst.md`, `vc-analyst.md`,
`bear-case-analyst.md`. The workflow runs those registered agents by name, so the agent files are
the prompts that actually run. The script only adds what is specific to the run (the brief, the web
setting, the other analysts' findings).

> **This is decision-support, not financial advice or a funding guarantee.** Market sizes,
> competitors, and funding comps are the easiest things to get wrong — the design forces sourced
> research, confidence flags, and an adversarial pass, but every estimate still needs the founder's
> own validation.

---

## Running the review

The script is shipped with the plugin at `workflow-scripts/market-review.js`. The command
(`.claude/commands/market-review.md`) starts it by path, so nothing is retyped:

```
Workflow({ scriptPath: "<plugin root>/workflow-scripts/market-review.js", args: { repo, idea, notes, webResearch, maxVerify } })
```

**Inputs** (`args` is a JSON object, not a string):

| Input | Required | Meaning |
|-------|----------|---------|
| `repo` | yes | Repo root; the Frame agent reads its README if it is a real project |
| `idea` | yes | The product or idea under review |
| `notes` | no | Stated stage, traction or constraints, or `''` |
| `webResearch` | no | Default `true`. `false` means model knowledge only, every figure flagged unsourced |
| `maxVerify` | no | Default 6, clamped to 1-12. How many cited URLs the Verify phase re-fetches |

The script throws straight away if `repo` or `idea` is missing.

**What it runs**, in five phases:

| Phase | Agents | Model |
|-------|--------|-------|
| Frame | 1 inline agent distils the venture brief | sonnet |
| Research | `autofeature:market-analyst`, `autofeature:market-gap-analyst`, `autofeature:vc-analyst` in parallel | sonnet |
| Bear case | `autofeature:bear-case-analyst` | opus |
| Verify (web only) | up to `maxVerify` inline agents, one per cited URL, funding comps first | sonnet |
| Synthesize | 1 inline managing-partner agent writes the memo | opus |

The Verify phase re-opens each cited URL and classifies it `confirmed`, `unconfirmed` (the page loads
but does not state the figure) or `dead`, and flags figures older than 18 months as stale. Citations
over the cap, or whose check failed, are not dropped: the memo tags them "not re-checked" and the
result lists them in `dropped.notRechecked`. If an analyst or the bear case fails, the memo is told
which section has no research behind it and the report header says so.

**What it returns:** the memo fields (`verdict`, `summary`, `usefulness`, `marketGap`,
`fundability`, `risks`, `nextSteps`, `investorOnePager`, `confidence`), plus `idea`, `web`, `brief`,
`sourcesCited`, `sources`, `citationsChecked` (counted in code), `verifiedCitations`,
`bear { killShots, graveyards }`, `lost`, `dropped`, and `report`: the finished memo in the format
below.

---

## Report output — Investment Memo

The script builds this memo in code and returns it as `report`. Save it as it is to
`.autofeature/market-review-[YYYY-MM-DD].md` and print it:

```
=== Market Review: [product / idea] ===
Stage: [stage]   Web research: [on/off]
Sources cited: [N]  ·  Re-verified: [confirmed] ✓ confirmed / [unconfirmed] ⚠ unconfirmed / [dead] ✗ dead[ · [stale] stale][ · [K] not re-checked]

VERDICT
  Useful?       [yes|no|partly] — [one line]
  Market gap?   [clear|contested|none] — [one line]
  Fundable?     [yes|no|conditional] — [one line]

Bottom line
  [summary — the honest read]

1. Useful?
  [usefulness — demand evidence, painkiller/vitamin, market size TAM/SAM/SOM with method]
  (tag each high-stakes figure inline per its citation verdict: [verified ✓] / [unverified ⚠] / [stale])

2. Market gap?
  [the gap, competitors/substitutes, the wedge, moat & copyability, why-now]

3. Fundable?
  Verdict:        [verdict]
  Likely stage:   [stage]  ·  Check: [checkRange]  ·  Valuation: [valuationBallpark]
  Comparable raises: [company stage amount @ valuation (year) — tag [verified ✓] / [unverified ⚠] / [stale] / [not re-checked] each]
  Milestones to unlock it: [milestones]
  If not VC:      [altFunding]

Top risks
  - [risk]   (incl. bear-case kill-shots)

Bear case
  - Kill-shots: [killShots]
  - Graveyards: [who tried & died, why]

Next steps
  1. [step]

Investor one-pager
  [investorOnePager]

Sources ([N])
  - [claim] — [url]
  …

⚠ Estimates are decision-support, not verified fact. Validate market size, comps, and demand before
  betting on them. This is not financial advice or a guarantee of funding.
```

After the memo, offer the next step. Ask with `AskUserQuestion`, not a typed menu: a typed menu ends the turn and hands the run to the session's model. One question with these choices:

- **Pressure-test a claim** — re-run research on one dimension
- **Build plan from gaps** — hand the gaps to `/autofeature:feature-review` or `/autofeature`
- **Save and finish** — keep the memo as written and stop

---

## Relationship to the other commands

| Command | Question |
|---------|----------|
| `/autofeature:market-review` (this) | Should this exist as a business — useful? gap? fundable? |
| `/autofeature:product-review` | Does the built product have gaps / broken flows? |
| `/autofeature:feature-review` | Should we build this one feature, and how? |
| `/autofeature` | Build & ship it. |

Natural flow: **market-review** (is the business real?) → **feature-review / product-review**
(is the product right?) → **/autofeature** (build it).

## Guardrails

- **Sourced or flagged.** Every market/competitor/funding number is either cited or explicitly marked
  unsourced/low-confidence. The bear-case pass exists to catch the rest. Never launder a guess into a fact.
- **Honest on venture-scale.** Plenty of useful products aren't VC-fundable. Say so and point to the
  right funding rather than forcing a unicorn frame.
- **Advisory only.** This command researches and advises. It does not raise money, contact investors,
  or build anything.
