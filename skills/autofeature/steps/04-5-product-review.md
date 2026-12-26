## Step 4.5: Product Review (Pre-Build)

A CEO / PM / flow-walker pass over the **product** before any code is written: does this feature, in
the context of what already exists, make product sense — and does it leave gaps or broken flows?
Runs the multi-agent product-review **Workflow**; its findings feed the plan.

**Skip this step entirely if:**
- Scope tier is `micro` (a one-file change doesn't warrant a product panel), **or**
- `FEATURE_REQUEST` contains the `[skip-product-review]` marker (this run is itself a fix the
  product review generated, or an SEO/narrow fix that opted out — prevents recursion).

Mark Task 4 completed and proceed to Step 5 in those cases.

**Started from an Ardour handoff?** Run it, and put the brief's "Decisions already made" into
`notes` as settled. A finding that reopens one is reported as "contradicts D<n>" for the user to
take back to the Ardour team. It is never folded into scope
(`${CLAUDE_PLUGIN_ROOT}/orchestrator/ardour-pack.md`, section 2f).

**Otherwise:**

Follow `${CLAUDE_PLUGIN_ROOT}/adapted/feature-product-review.md` in **`feature` mode**. Call the
shipped script by path. Pass `args` as a JSON object, not a string:

```
Workflow({
  scriptPath: "${CLAUDE_PLUGIN_ROOT}/workflow-scripts/product-review.js",
  args: {
    repo:         "[pwd]",
    mode:         "feature",
    featureBrief: ".autofeature/designs/[slug]-[date].md",
    notes:        "[FEATURE_REQUEST]",
    siteUrl:      "[SITE_URL if a deployed site is known, else '']"
  }
})
```

The workflow maps the existing product + the proposed feature, fans out the three lenses, verifies
high-severity gap/flow claims against the real code, and returns a synthesis plus a finished `report`. Append `report` to the
Feature Brief under `## Product Review` (summary, prioritized findings, recommended next features) —
the planner in Step 5 reads this section.

### Mode handling

**AUTOMATED:** Fold 🔴/🟡 **in-scope** gaps into the work (Step 5's plan picks them up from the
brief). Surface a **User Challenge** (emergency stop) *only* when a finding means the feature **as
requested** would ship a broken core flow or a half-capability — i.e. building it as-asked
contradicts the user's actual goal. Otherwise proceed; never silently expand scope beyond closing
in-scope gaps.

**CHECKPOINT:**
> Product review (pre-build) found [C critical, H high] gaps/flow issues for this feature:
>
> [summary + top findings]
>

Then ask with `AskUserQuestion`: **Proceed as planned** (log the rest as fast-follows), **Expand scope** (close the 🔴/🟡 in-scope gaps before building), **Revise the request** (the user says what to change) or **Abort**.

**Model Plan:** if a 🔴 broken-flow finding was folded into scope, rule **E4** fires — set the
architects' `design` rows in the `## Model Plan` to `opus` (reason: `E4 — [finding]`).
