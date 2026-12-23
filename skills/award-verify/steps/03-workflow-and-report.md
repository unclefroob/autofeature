## Step 3: Run the Workflow

Read `.autofeature/awards/<CODE>/verify-args.json` and pass its content as `args`. It is a JSON object
(`{ award, rows, choices }`), not a string, and the script cannot read the file itself.

```
Workflow({ scriptPath: "${CLAUDE_PLUGIN_ROOT}/workflow-scripts/award-verify.js", args: { award: "<CODE>", rows: <the rows array from verify-args.json>, choices: <its choices array> } })
```

`choices` are the questions the award leaves open, which each customer answers in the app. The readers
never see them. The reviewer of a disagreement does, because a row that holds the starting answer to
such a question looks like a defect to anybody who is shown only the clause: on 23 December 2026 one was
"corrected" on a high-confidence finding and had to be put back. Before changing a row on any finding,
look for a choice on the same clause in `src/rules/readings/`.

Cost scales with **distinct `(table, clause_text)` groups, not row count**: two blind readers per group
always, and one skeptic per distinct dispute where a shipped row disagrees. Step 2 printed the group count. For a first run on
a whole award, say so before firing it; this is real spend, not a cheap lint pass. A `clauses:`-scoped
re-check after a variation is small enough to run without asking.

The workflow runs in the background and returns a finished `report` string. When it finishes, save that
report (Step 4) and print it; do not rebuild it.

## Step 4: Report

The workflow's `report` is the report. It was built in code so this turn only has to save and print it,
whatever model the session happens to be on when the workflow finishes. It holds, in this order:

1. **What was not checked**: rows cut by the limit, rows lost inside the workflow, **unresolved** rows
   (a reader disagreed with the shipped row and the skeptic never returned; re-run scoped to these
   clauses, an unresolved disagreement is not a pass) and skipped rows. These come first because a
   total read before them overstates the run.
2. **Confirmed defects** (`confidence: high`): the clause, the shipped value, what the skeptic says it
   should be and why. These block: either fix the row and re-run this command scoped to that clause, or
   write the override and the reason into `.autofeature/awards/<CODE>-map.md`.
3. **Confirmed defects** (`medium`/`low`) and **cleared disagreements**, for the review pack, not a
   blocker.
4. **Coverage of this run.** Put Step 2's `PULLED` of `COUNTED` and its excluded rows beside the
   workflow's coverage line, and if this was a `clauses:`-scoped run, say plainly that the rest of the
   award was **not** re-checked this time.

If invoked standalone (not from `award-map`), append the findings to
`.autofeature/awards/<CODE>-review.md` under a `## Semantic verification — <date>` heading rather than
overwriting anything already there.
