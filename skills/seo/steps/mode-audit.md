## Step 3 (AUDIT MODE): Run the SEO Audit

Two sources of truth are combined:
1. **Codebase scan** (`feature-seo-audit.md`) — what's in the source files before deploy. Catches missing packages, wrong config, broken Netlify rules, semantic HTML issues.
2. **Live site analysis** (`claude-seo` skills) — what crawlers actually see after deploy. Catches JS rendering failures, missing meta on the rendered page, schema errors, Core Web Vitals.

Run both in parallel where possible for speed.

### 3a. Codebase scan (always)

Spawn as a subagent to keep findings out of main context:

```
Agent({
  run_in_background: false,
  description: "SEO codebase scan",
  subagent_type: "general-purpose",
  model: "sonnet",   // audit analysis — orchestrator/model-tiers.md
  prompt: "Read and execute ${CLAUDE_PLUGIN_ROOT}/adapted/feature-seo-audit.md — Step 1 (codebase scan)
  and Step 3 (Netlify check), then the findings list and 'Code checklist' count from Step 4.
  Do NOT run Step 2 (live fetch) or Step 5; the live check is done separately.
  Repo: [pwd]
  HAS_NETLIFY: [true|false]  NETLIFY_SITE_ID: [id or none]
  Follow ${CLAUDE_PLUGIN_ROOT}/orchestrator/run-limits.md.
  Return the full structured findings list with severity tags. Under 600 words."
})
```

### 3b. Live site analysis (if SITE_URL available)

Run all three in a **single parallel message**:

```
[single message — all three Agent/Skill calls]

Skill({ skill: "claude-seo:seo-technical", args: SITE_URL })
  → JS rendering check, robots.txt, crawlability, Core Web Vitals, AI crawler config

Skill({ skill: "claude-seo:seo-audit", args: SITE_URL })
  → Full crawl-based audit: up to 500 pages, 15 specialist subagents, health score
  → Note: this is thorough and may take several minutes. Never start a second crawl while one is
    running. Waits follow ${CLAUDE_PLUGIN_ROOT}/orchestrator/run-limits.md section 2; if it will not
    finish, report what the other two returned and say the crawl did not finish.

Skill({ skill: "claude-seo:seo-page", args: SITE_URL })
  → Deep analysis of the homepage: on-page elements, content, meta, schema
```

If the `claude-seo` skills are not installed, run Step 2 of `feature-seo-audit.md` (the plain
WebFetch check of the live head, robots.txt and sitemap) in one more subagent in its place.

If no SITE_URL: skip 3b. After the codebase scan, surface this message:
> ⚠️ No live URL — codebase scan only. For a complete audit (what crawlers actually see), re-run with `url: https://yourdomain.com`. The most impactful issues (React SPA rendering, meta tag rendering) require a live URL to confirm.

### 3c. Merge findings into unified report

Combine results from 3a and 3b. Deduplicate — if the same issue appears in both (e.g., "no sitemap"), merge into one finding. Mark source: `[code]` for codebase-only findings, `[live]` for crawl-only, `[both]` for confirmed in both.

Scores are defined once, in `feature-seo-audit.md` Step 4 "Scoring": the code checklist count
(`N of 8`) from 3a, and the live 0-100 health score from `claude-seo:seo-audit` when 3b ran. Show
both, labelled, and never merge them into one number.

Save full merged report to `.autofeature/seo-audit-[YYYY-MM-DD].md` and set `SEO_AUDIT_PATH` to it.

### 3d. Show summary and offer next steps

After the audit report is shown, print this lead-in first:

```
Found [N] SEO issues ([C] critical, [H] high, [M] medium).
```

First settle what happens next by `${CLAUDE_PLUGIN_ROOT}/orchestrator/decisions.md` section 3. A request
that asked for a report only, or that was a question, stops at the report. A request that said to fix,
or an owner file with `after-audit: fix`, goes straight to **Fix everything found** without asking.

Otherwise ask with `AskUserQuestion`, not a typed menu: a typed menu ends the turn and hands the run to the session's model. One question, four choices:

- **Fix everything found** (recommended): every issue the code can fix.
- **Fix one issue**: pick from the numbered list.
- **Create a Trello card**: file this work as a card.
- **Audit only**: no changes.

**If everything is to be fixed:**
Set `FIX_REQUEST = "Fix every SEO issue found in the audit at [SEO_AUDIT_PATH]"` and proceed to Fix Mode (Step 4).

**If "Fix one issue" selected:**
Show numbered list of critical + high findings. User selects one or more. Set `FIX_REQUEST = [selected issues]` and proceed to Step 4.

**If "Create a Trello card" selected:**
Proceed to Step 3e (Trello card creation).

**If "Audit only" selected:**
Print the audit path and exit.

### Step 3e: Create Trello Card (if selected)

Ask: "Which Trello list should I add this to?" — call `mcp__trello__get_lists` to show available lists on the active board.

Card format:
```
Title: SEO improvements — [project name]

Description:
## Audit Summary
[Date] audit of [SITE_URL or project name]

🔴 Critical: [N issues — brief list]
🟡 High: [N issues — brief list]
🟢 Medium: [N issues — brief list]

## Recommended Action
[Top 2-3 fixes with effort estimates]

Full audit: .autofeature/seo-audit-[date].md
```

Call `mcp__trello__add_card_to_list` with the formatted card. Confirm success. Exit.
