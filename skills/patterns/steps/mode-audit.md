## Step 2 (AUDIT MODE): Census the Repo

### 2a. Run the census workflow

The surface map, the four census groups and the merge all run inside a shipped script, so the
census agents' raw answers never enter this conversation. Call it by path. Pass `args` as a JSON
object, not a string:

```
Workflow({
  scriptPath: "${CLAUDE_PLUGIN_ROOT}/workflow-scripts/patterns-census.js",
  args: {
    repo:           "<pwd>",
    methodology:    "${CLAUDE_PLUGIN_ROOT}/adapted/feature-patterns-audit.md",
    patternsFile:   "<PATTERNS_FILE or ''>",
    patternsStatus: "DRAFT" | "ACTIVE" | "",
    focus:          "",          // a drift area name to census only that (fix mode), else ''
    date:           "<today, YYYY-MM-DD>"
  }
})
```

What the script does: one Sonnet agent builds the surface map (methodology "Audit procedure" step 1,
including the era spread), then the four census groups run in parallel on Sonnet (A: structure,
handlers, naming, tests · B: validation, auth-scoping, security smells, canonical-helper hunt · C:
errors, logging, dead scaffolding · D: data access, dates, performance smells). Each group samples at
least 12 files across eras and applies the **canon selection rules** per dimension (Canonical,
`⚖ PROPOSED` with options and a recommendation, or Silent). The merge runs in code: one entry per
dimension, variants and drift examples deduplicated by `file:line` with the worst severity kept,
helpers and smells deduplicated, and a contested call outranks a clean one.

Bounds: the fan-out is fixed at four groups. A group that fails is listed in `lost` with the
dimensions it owned, and the report says they are not covered. The audit report shows at most 6
drift examples per dimension and says how many more the result holds.

It returns `surfaceMap`, `dimensions`, `helpers`, `securitySmells`, `perfSmells`,
`deadScaffolding`, `urgent` (🔴 security smells), `decisions` (the `⚖ PROPOSED` list), `counts`,
`auditReport` (the full report in the methodology's format), `report` (a short summary) and `lost`.

### 2b. Save, draft, report

1. If `urgent` is not empty, show it to the user **now**, first, above the pattern summary. Don't
   bury a live auth hole under style findings. Recommend `security-review` for depth; this audit
   samples, it does not prove absence. (`report` already leads with it.)
2. Write `auditReport` as it is to `.autofeature/patterns-audit-[YYYY-MM-DD].md`. Set `AUDIT_PATH`.
3. Patterns file, drafted from the returned `dimensions`, `helpers` and `decisions`:
   - No `PATTERNS_FILE`, or status DRAFT → write/rewrite `.autofeature/patterns.md` as
     `status: DRAFT` per the template (≤150 lines; repo-specific decisions only).
   - Status ACTIVE → leave it untouched; append the proposed changes to the audit report under a
     `## Proposed amendments` section instead.

Show the user `report` (drift areas ranked by severity with counts, the `⚖ PROPOSED` decisions) and
the two artifact paths.

### 2c. Offer next steps

The `report` already contains this lead-in, so do not print it twice:

```
Pattern census done: [N] dimensions with a clear canon, [M] ⚖ decisions open, [K] drift findings (🔴 [a] / 🟡 [b] / 🟢 [c]).
```

First settle what happens next by `${CLAUDE_PLUGIN_ROOT}/orchestrator/decisions.md` section 3. A request
that asked for a report only, or that was a question, stops at the report. A request that said to fix,
or an owner file with `after-audit: fix`, goes straight to **Fix everything found** without asking.

Here "everything" is **Establish now**, with its one question about the ⚖ decisions (they set the rules for all
later code, so they are the user's), and then converging every drift area, one commit each.

Otherwise ask with `AskUserQuestion`, not a typed menu: a typed menu ends the turn and hands the run to the session's model. One question, four choices:

- **Establish now** (recommended): resolve the ⚖ decisions and activate the canon.
- **Converge a drift area**: pick one area to fix via `/autofeature`.
- **Create a Trello card**: file this work as a card.
- **Audit only**: stop here.

**Establish now** → proceed to Step 3. **Converge a drift area** → show drift areas; user picks; proceed to Step 5 with it as
`FIX_SCOPE`. **Create a Trello card** → `mcp__trello__get_lists`, ask which list, card titled
`Patterns establish — [repo]` with the decisions list + `AUDIT_PATH`. Exit. **Audit only** → print paths, exit.
