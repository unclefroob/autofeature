## Step 5: Run the Workflow

Make the run file. It copies the clause-audit folder into a new run folder (the next `af-award-clauses`
overwrites the group files, and an audit's inputs are what its verdicts are read against), points the
args at the copies and writes the script with the args inside it:

```bash
af-award-run-file award-clause-audit <service>/.autofeature/awards/<CODE>/clause-audit/workflow-args.json \
  --copy <service>/.autofeature/awards/<CODE>/clause-audit
```

It prints the line to start it: `Workflow({ scriptPath: "<run folder>/run.js" })`.

Step 2 printed how many lines of `.autofeature/awards/app-does.txt` go to every auditor: what the
calling app does itself, so a duty met there is not reported as a gap. If it said NONE, write the file
first (one duty a line, with the app file that does it; the app's owners are the source, not memory)
and run Step 2 again.

Unlike `award-verify`, the clause text is **not** passed inline. A whole award's verbatim text is
hundreds of kilobytes and the auditors need to read files anyway to check citations, so they are handed
paths and read them.

Cost is **one auditor per group plus one synthesizer**, nine agents for a 332-clause award at the
default group size (the summary prints the number). That is small next to `award-verify`. It is not
small in wall time: each auditor reads dozens of clauses in full and opens test files to confirm what
the citation index only suggests, and that reading is the work. Say the group count and the agent count
before firing it. A `sections:`-scoped re-audit is one or two agents and can be run without asking.

The workflow runs in the background and returns a finished `report` string. When it finishes, save that
report (Step 6) and print it; do not rebuild it.

## Step 6: Report

The workflow's `report` already holds this order, built in code so this turn only has to save and print
it, whatever model the session is on when the workflow finishes. Add item 5 from the Step 2 summary.

1. **Unverdicted clauses first, before any count.** `cutByLimit`, `unverdicted` and `lostGroups` from the workflow. A
   run that verdicted 290 of 332 clauses did not audit the award — it audited 290 clauses and does not
   know about 42, and each of those is in the same state the sixteen gaps were in: nothing pointing at
   it and nothing saying so. Re-run those sections scoped before quoting a total. Leading with the
   number that looks like success is how the previous four layers were read.
2. **Gaps** (`severity: high` in `defects`) — the clause, the obligation its text imposes, and what the
   service does instead of implementing it. Ordered by what **underpays**: a missing penalty reaches a
   payslip and nobody notices; a missing check refuses a lawful roster loudly and gets fixed the same
   day. These are the output.
3. **Mismodelled** — what is modelled contradicts the clause, both sides quoted. Cross-check any of
   these against `/autofeature:award-verify` scoped to that clause before acting: this command did not
   re-derive the predicate and is not the better instrument for deciding a row is wrong.
4. **Modelled but untested**, and the `test_plan` — the deduped work list. Say plainly that it is a set
   of proposals: an agent wrote each entry from a clause and a file listing, so the file it names may
   not be the right home and the assertion may need the award read again before it can be written.
5. **The two ledger reconciliation numbers from Step 2** — clauses with no ledger row, ledger rows with
   no clause. Report them even on a clean audit; they are facts about the ledger, not opinions of an
   agent, and they are the cheapest evidence in the run.
6. **Coverage of this run** — clauses audited, of how many in the award, and the counts whole:
   `143 tested / 136 not-applicable / 37 modelled-untested / 16 gaps / 0 mismodelled`. Quote all five.
   "16 gaps" alone is read either as a catastrophe or as a rounding error depending on the reader's
   mood; the other four numbers are what make it a measurement. If this was a `sections:`-scoped run,
   say plainly that the rest of the award was **not** looked at.

Append the findings to `.autofeature/awards/<CODE>-review.md` under a `## Clause audit — <date>` heading
rather than overwriting what is already there.
