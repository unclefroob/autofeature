## Step 3: Run the Workflow

Make the run file from the args Step 2 wrote. It is a copy of the workflow script with the args inside
it, in a new folder for each run, so the args are never retyped and the inputs of a run that found
something are still there after the next one:

```bash
af-award-run-file award-verify <service>/.autofeature/awards/<CODE>/verify-args.json
```

It prints the line to start it: `Workflow({ scriptPath: "<run folder>/run.js" })`. Options go on the
same line (`--set mode=each`, `--set batches=4`).

**Batched or each.** Above 40 distinct clause texts the workflow runs batched: the clause texts split
across four files, two blind readers per file (8 readers), then ONE skeptic, on opus, with the service's
code open, rules on every disagreement and sorts each into a real fault (with a severity and who it
underpays), a recorded customer choice, an internal field, or a reader error. At or below 40, two
readers per clause text and a skeptic per dispute, as before. On MA000009 (149 rows, 73 clause texts) the
second way meant about 150 agents; batched, 9, with the same faults found. The batched run also returns
every reader's answers (`readerAnswers`): save the result, and after fixing a row, `af-award-verify-batch
diff <CODE> <saved result>` runs the diff again over them without new readers.

**Internal fields are not disputes.** `window_days` on roster rules, `priority` on conditions and
`trigger` on allowances are the engine's wiring; a clause cannot settle them, and a reader guesses. On
MA000009 61 of the disagreements were these, and they hid the one that changed pay. They are listed in
their own section and sent to no skeptic. Hours, days, limits, percentages, times and kinds always are.
Which rate wins (what `priority` decides) is checked by the scenarios and the golden tests instead.

`choices` are the questions the award leaves open, which each customer answers in the app. The readers
never see them. The reviewer of a disagreement does, because a row that holds the starting answer to
such a question looks like a defect to anybody who is shown only the clause: on 23 December 2026 one was
"corrected" on a high-confidence finding and had to be put back. Before changing a row on any finding,
look for a choice on the same clause in `src/rules/readings/`.

Cost in `each` mode scales with **distinct `(table, clause_text)` groups, not row count**: two blind
readers per group, and one skeptic per distinct dispute. Batched, it is 8 readers and one skeptic
(two skeptics past 80 disputes). Step 2 printed the group count and which mode applies. For a first run
on a whole award, say so before firing it. A `clauses:`-scoped re-check after a variation is small
enough to run without asking.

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
3. **Confirmed defects** (`medium`/`low`), each with who it underpays, **cleared disagreements** (in a
   batched run each says which: customer choice, internal field or reader error) and **internal fields
   only**, for the review pack, not a blocker.
4. **Coverage of this run.** Put Step 2's `PULLED` of `COUNTED` and its excluded rows beside the
   workflow's coverage line, and if this was a `clauses:`-scoped run, say plainly that the rest of the
   award was **not** re-checked this time.

If invoked standalone (not from `award-map`), append the findings to
`.autofeature/awards/<CODE>-review.md` under a `## Semantic verification — <date>` heading rather than
overwriting anything already there.
