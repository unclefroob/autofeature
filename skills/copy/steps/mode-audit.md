## Step 2 (AUDIT MODE): Run the Copy Audit

### 2a. Run the audit workflow

Surface discovery, the per-bucket auditors and the merge all run inside a shipped script, so the
auditors' raw answers never enter this conversation. Call it by path. Pass `args` as a JSON object,
not a string:

```
Workflow({
  scriptPath: "${CLAUDE_PLUGIN_ROOT}/workflow-scripts/copy-audit.js",
  args: {
    repo:        "<pwd>",
    methodology: "${CLAUDE_PLUGIN_ROOT}/adapted/feature-copy-audit.md",
    scanPath:    "<SCAN_PATH or ''>",
    voiceFile:   "<VOICE_FILE or ''>",
    project:     "<project name>",
    date:        "<today, YYYY-MM-DD>"
  }
})
```

What the script does: one Sonnet agent maps where copy lives (the methodology's "Where copy lives"
section), the files are grouped into at most 4 surface buckets, one Sonnet auditor per bucket
applies the tell catalogue, severity rubric and rewrite rules, and the merge runs in code: identical
strings are deduplicated into one finding with every location listed, the worst severity wins, and a
string the code matches on anywhere stays `flagOnly`.

Bounds: at most 4 auditors and 40 files per auditor. Files over the cap are not audited; they are
listed in `dropped.files` and in the report, so re-run with `path:` to cover them. A bucket whose
auditor failed is listed in `lost`.

It returns `findings` (each with `bucket`, `surface`, `locations`, `current`, `tells`, `severity`
high/medium/low, `rewrite`, `flagOnly`), `exempt`, `counts`, `buckets`, `auditReport` (the full
report in the methodology's format), `report` (a short summary), `dropped` and `lost`.

### 2b. Save and show

Write `auditReport` as it is to `.autofeature/copy-audit-[YYYY-MM-DD].md` and set
`COPY_AUDIT_PATH`. Print `report` to the user: counts by severity, the worst offenders with current
→ suggested side by side, and the patterns across the codebase.

### 2c. Offer next steps

Skip this step if `AUTO_FIX=true` — go straight to Step 3 with `FIX_SCOPE = all findings`.

The first line of `report` is already this lead-in, so do not print it twice:

```
Found [N] AI-sounding strings (🔴 [n] high, 🟡 [n] medium, 🟢 [n] low).
```

First settle what happens next by `${CLAUDE_PLUGIN_ROOT}/orchestrator/decisions.md` section 3. A request
that asked for a report only, or that was a question, stops at the report. A request that said to fix,
or an owner file with `after-audit: fix`, goes straight to **Fix everything found** without asking.

Otherwise ask with `AskUserQuestion`, not a typed menu: a typed menu ends the turn and hands the run to the session's model. One question, four choices:

- **Fix everything found** (recommended): rewrite every finding, 🔴, 🟡 and 🟢.
- **Rewrite one surface**: pick a surface from the list, then rewrite it.
- **Create a Trello card**: file this work as a card.
- **Audit only**: no changes.

**Fix everything found** → `FIX_SCOPE = all findings`, proceed to Step 3.
**Rewrite one surface** → show surfaces with finding counts; user picks; proceed to Step 3.
**Create a Trello card** → call `mcp__trello__get_lists`, ask which list, create a card titled
`Copy de-AI pass — [project]` with the severity summary + `COPY_AUDIT_PATH`. Exit.
**Audit only** → print `COPY_AUDIT_PATH` and exit.
