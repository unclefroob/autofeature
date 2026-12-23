## Step 4: Expressiveness triage — HARD CHECKPOINT

Walk **every** clause and sub-clause in the enumeration and assign each one:

| | |
|---|---|
| `expressible` | which table and which fields say it |
| `needs_capability` | what field or `kind` is missing, and what building it costs |
| `refuse` | why it cannot be modelled faithfully, and what the API returns instead |
| `not_applicable` | it names the instrument, defines terms, or is otherwise nothing to act on |
| `evidence` | an obligation the employer must DO rather than pay, so an evidence contract |
| `open_reading` | genuinely ambiguous, so a per-employer interpretation setting |

Fan this out over clause families rather than doing it in one context. One
agent per family, each given `rule-tables.md`, the fetched text for its clauses,
and the Step 3 shape. Model per `orchestrator/model-tiers.md`, with this step
pinned to **opus**, because it is the judgement the whole run rests on and it is
where the closed vocabularies get respected or quietly bent.

The fan-out is a shipped workflow, so the check that every clause came back is
done in code rather than asked for in a prompt and trusted. First write the
families from `src/awards/<CODE>/enumeration.ts`: every clause and every
sub-clause id, each in exactly one family (one family per top-level clause or
schedule, or a few small neighbours together), as
`.autofeature/awards/<CODE>/triage-families.json` in the service:
`[{ "name": "cl 15-16", "clauses": ["15", "15.1", ...] }]`. Check that the ids
across all families, concatenated, are the enumeration's full list. Then read
that file and pass its content inside `args`, which is a JSON object, not a
string (the script cannot read files):

```
Workflow({ scriptPath: "${CLAUDE_PLUGIN_ROOT}/workflow-scripts/award-map-clauses.js", args: { award: "<CODE>", service: "<service path>", ruleTables: "${CLAUDE_PLUGIN_ROOT}/awards/rule-tables.md", textFile: "<service path>/data/raw/award-text-<CODE>.json", shapeFile: "<service path>/.autofeature/awards/<CODE>-map.md", families: <the array from triage-families.json> } })
```

Each family agent runs on opus with a schema whose value is one of the six
above, and the script then checks that every expected clause came back exactly
once. It returns `unverdicted`, `unexpected`, `duplicates`, `lostFamilies`,
`cutByLimit`, `counts`, the `triage` table, the `sharedCodeDefects` list and a
finished `report` with anything missing listed first. **If `unverdicted`,
`lostFamilies` or `cutByLimit` is not empty, stop**: re-run those families
before presenting anything, because a clause with no value is one the ledger
will never know about. When it finishes, save the `report` into the state file
and present it; do not rebuild it.

Every entry cites its clause and quotes the sentence it turns on.

Every `open_reading` entry gets a destination, not just a label: it becomes a
**customer choice**, a reading in `src/rules/readings/<CODE>.ts` (or
`shared.ts` where other awards have the same words) that states the question, the
options and what each does to pay or findings. The owner's rule is that
Rosterio applies the customer's reading and never picks one quietly: both
readings are shown, and the one it starts from must not pay an employee less
(`test/readings-defaults.test.ts` enforces that). `docs/award-rules.md`,
"Readings", is the how; only a rule which can name the breaching day may carry a
pay consequence.

**"By design" is a claim that gets checked.** It says no system can hold the
fact: was the agreement genuine, was the refusal reasonable. The clause audit at
Step 7.6 reads every one of them again against the clause. Anything that could be
asked, recorded or compared is `needs_capability` or `evidence`, however dull.

### A capability is not built until it can reach production

Every approved `needs_capability` item is a schema change, and a schema change
that exists only in `db/schema.sql` reaches a FRESH database and never a
populated one — `schema-load.sh` finds the schema present and skips. Mapping the
second award added five columns and tables this way; three had no migration, the
whole test suite passed against a schema production did not have, and the first
priced shift in production would have raised `column "classification_levels" does
not exist`.

So an approved capability owes three things, not one: the column, a file in
`db/migrations/` (written so it can run twice), and a passing
`test/schema-drift.test.ts`. A new kind or unit also owes a line in this
plugin's `workflow-scripts/award-verify.js`, or Step 7.5 stops. Say so at the
checkpoint, because the cost quoted for a capability is wrong without them.

### The second award finds bugs in the first — expect it, and ship them separately

The most valuable output of a second mapping is not the second award. It is the
defects a different award SHAPE exposes in code that only ever had to serve one:

- a Sunday penalty split by classification, which retail does not have, found
  `rule_condition` with no classification predicate — **every level 2 and 3
  employee's Sunday priced 25 points light**, silently, on the highest-volume
  penalty day
- a casual-majority workforce found s123 excluding casuals from notice but not
  redundancy, so a nine-year casual showed nil notice beside sixteen weeks
- fetching a second award's NES text found a parser embedding page headers in
  seven sections of the Act already being cited as verified

None of those is `needs_capability` in the vocabulary sense and none belongs in
this award's branch. **They fix an award already in production, so they ship
first and separately**, on their own merits and their own review. Holding a live
underpayment behind an unfinished mapping is the wrong trade.

Record them in the triage as a fourth list — *defects in shared code this award
revealed* — and get a decision on each before Step 5.

**It runs the other way too.** A clause fixed on one award is often in the same
words on another, and nothing carries the fix across. `af-award-compare` (Step 5)
lists those from the other awards' side. When a defect is found here in words
another award shares, check that award as well and put it on this list.

**Stop and present to the user:** the triage table, and separately and
prominently the `needs_capability` and `refuse` lists, which together are the
ledger of what this award will not be able to say. Ask which `needs_capability`
items are in scope for this run. Everything not approved becomes a refusal with a
`By design:` or `Pending:` disposition. This is a checkpoint in `mode:automated`
as well.
