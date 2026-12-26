---
name: award-scenarios
description: |
  Behavioural verification for an award already mapped into rosterio-compliance-service: prices real, whole employment situations and reasons — from the award's own words, independently and twice — about whether the pay comes out right.
  Standalone and re-runnable. Use it after `award-close` finishes an award, after a wage review.
argument-hint: "<AWARD_CODE> [only: <scenario-id,...>]"
model: sonnet
allowed-tools:
  - Bash
  - Read
  - Write
  - Edit
  - Workflow
---

**Models.** Every agent this command spawns names its model and passes `run_in_background: false`, per `${CLAUDE_PLUGIN_ROOT}/orchestrator/model-tiers.md`. Fable is used only when the user asks for it (`model: fable`, plain words such as "use fable", or `agents-model: fable` in their owner file). If your environment says you are running on a Fable model, say once: "This session is on Fable, so the orchestration follows Fable after this turn. Agents stay on Sonnet and Opus." Then carry on.

# AutoFeature — Award Behavioural Verification

Checks that a real situation is PAID correctly, not that each rule is correct. `/autofeature:award-verify`
re-derives every predicate row from its clause and diffs it against what shipped — a row-level check. This
is a system-level one: it prices a whole employment situation, the way a payroll officer would describe it,
and asks whether the money the engine returns is what the award actually requires.

The two catch different things, and neither subsumes the other. A rule can be perfect against its clause
and still combine wrongly with the rule beside it; a penalty can be missing entirely, in which case there
is no row for `award-verify` to check and the engine simply returns a smaller number. A clean run of one
is not a clean run of both.

Read `${CLAUDE_PLUGIN_ROOT}/awards/scenario-workflow.md` in full before Step 3. It has the reasoning for
the three disciplines that make the judgement trustworthy; the script itself is
`${CLAUDE_PLUGIN_ROOT}/workflow-scripts/award-scenarios.js`, started by path in Step 3. Do not re-derive the
mechanism or retype the script.

## The scenarios are content, and they are grounded

The situations live in `test/scenarios/<AWARD>.ts` in the service, version-controlled, human-readable, and
authored against the award as LOADED rather than from anyone's memory of what a retail or hospitality award
pays — the spans, penalties, overtime thresholds, break bands and shiftwork windows are all read out of
the mapped award first. Each scenario states the situation in prose, the clauses that govern it, and the
one interaction it probes. It carries no expected number: supplying one would defeat the point, which is
that the expected pay is derived from the award at run time and only then compared.

Adding a scenario is editing that file. A good one targets a place two rules meet — a junior casual after
6pm, a Sunday that is a public holiday, overtime that lands on a Saturday, a shiftworker crossing midnight
— rather than a single rule in isolation, which `award-verify` already covers.

## Missing information is a design task (always active)

If a scenario cannot be judged because a fact is not captured — the reasoner needs to know whether an
employee regularly works Sundays, or whether a cold chamber was below zero, and nothing carries it — that
is not a stop. It is the same design task the other award commands hold: name the channel that should
carry the fact (the `employee-facts` list, a `RequiredInput` a finding raises, or a named new record) and
specify it concretely. The one legitimate stop is a fact no system could hold — a judgement, an intention.


## Where things stand

Collected as this command loaded, for the folder it was started in. If the target repo is a
different folder, or something has changed since, run `af-context award <folder>` again and trust
that instead.

```!
af-context award 2>/dev/null || echo "(af-context did not run. Collect these facts in the first step.)"
```

**`--steps`.** If the arguments are exactly `--steps`, print this command's step headings, one per
line, and stop. Read nothing else and run nothing.

## Step 1: Resolve the service and connect


The service folder, its branch and state are already under "Where things stand" above. Run the `af-award-db path` command below only if that block is missing or out of date. The count check still runs, because that block is a snapshot, not proof of the database.

Every database step goes through `af-award-db`, a script the plugin puts on the path. It finds the
service, loads `.env`, prints which database it is about to use (host only, never the password), and
refuses with a `STOP:` line if that is not the local database. Each Bash call is a fresh shell, so the
script is what makes every call say where it is pointed.

```bash
af-award-db path      # the service path
af-award-db local -- psql_query "SELECT count(*) FROM rule_clause_group WHERE instrument_id = '<CODE>'"
```

Zero means map it first with `/autofeature:award-map`: there is nothing to price against.

Confirm scenarios exist for it: `test/scenarios/<CODE>.ts`. If none, this award has no behavioural suite
yet; author one against its clauses before running, or say plainly that there is nothing to check.

## Step 2: Price every scenario, deterministically

```bash
af-award-db local -c 'mkdir -p .autofeature/awards/<CODE>
git check-ignore -q .autofeature/awards/<CODE>/x || echo ".autofeature/awards/*/" >> "$(git rev-parse --git-path info/exclude)"
npm run --silent scenarios -- <CODE> > .autofeature/awards/<CODE>/scenarios.json'
```

(The second line keeps the generated files out of git; `--silent` keeps npm's own header lines out of
the JSON. The award code is passed to the script: with none it prices MA000004, which is how a run
meant for another award once would have judged General Retail's scenarios under the wrong name.) This runs each scenario through the engine
in-process, gathers the verbatim clause text for the clauses it cites, and emits one self-contained
record per scenario: the situation, the exact input, the clause text, and what the engine actually did,
a refusal included. It is the deterministic half: no judgement, just the engine's answer and the award's
words, both of which have exactly one value.

Read the file and confirm it parsed and every scenario is present. The records are its `scenarios`
array. A scenario whose `engine.outcome` does not match its `expect` (a `price` that refused, a
`refused` that priced) is already a finding worth noting before the workflow runs, because it is a
disagreement the shapes alone reveal.

**Every priced record shows every line of its total**: `segments`, `minimumPayments`,
`mealBreakPayment`, `waitingToBePaid`, `allPurposeAllowances`, `higherDuties`, beside `total` and
`totalWithAllowances`. Check one by hand. A record that prints segments alone sends the readers to
argue with a total they cannot see, which on MA000009's first run made every scenario with a minimum
payment a dispute. If the service's `scripts/scenarios.ts` leaves a line out, add it there first; the
workflow also lists any record whose segments do not make its total and that lacks those fields.

If invoked with `only:`, filter the array to those ids before Step 3, and say in the report that the rest
were not run this time.

## Step 3: Run the Workflow

Make the run file. It puts the scenarios, the award's customer choices and the service's path inside a
copy of the workflow script, in a new folder per run, so no input is retyped and no run's inputs are
overwritten by the next:

```bash
af-award-db local -c 'af-award-run-file award-scenarios .autofeature/awards/<CODE>/scenarios.json --set award=<CODE> --choices'
```

(For `only:`, write the subset to a file of its own first and pass that.) It prints the line to start it:

```
Workflow({ scriptPath: "<run folder>/run.js" })
```

**The adjudicator is given the customer choices** (`--choices`), as `award-verify`'s skeptic is. A
scenario priced on the starting answer of an open question reads as a defect to anybody shown only the
clause: on MA000009 the adjudicator called two recorded choices engine defects. With them it rules
`customer_choice`, which the report lists on its own.

Above 10 scenarios the workflow runs **batched**: the scenarios split across three files, two blind
readers per file, then one adjudicator (on opus) for them all, with the code open. Below it, two readers
and an adjudicator per scenario. MA000009's 22 scenarios were 66 agents one way and 7 the other, with
the same findings. `--set mode=each` or `--set mode=batched` overrides; `--set batches=<n>` changes the
number of files. Say the agent count before starting either.

The workflow runs in the background and returns a finished `report` string. When it finishes, save that
report (Step 4) and print it; do not rebuild it.

## Step 4: Report

The workflow's `report` already holds this order, with anything cut by the limit or lost listed first.
It is built in code so this turn only has to save and print it.

0. **Records missing lines of their total**, if any: fix `npm run scenarios` and run again before
   reading the rest.
1. **Engine defects** — the engine contradicts the award on a real situation. For each: the scenario, the
   segment or finding in dispute, what the award requires instead, the clause, and the DIRECTION —
   `underpays` blocks hardest, because it reaches a payslip unnoticed. These are the output. Fix the rule
   or the engine and re-run scoped to that scenario with `only:`.
2. **Customer choices** — the difference is a question the customer answers, priced on its starting
   answer. Not a defect; check the starting answer is one the clause allows.
3. **Ambiguous** — the award genuinely leaves it open, or the clause text the readers were given was not
   enough to decide. The first is a note for the review pack; the second means the scenario should carry
   more clauses. Neither is a pass and neither is a defect.
4. **Seed-wrong** — the scenario is mis-specified: fix `test/scenarios/<CODE>.ts`, not the engine.
5. **Confirmed** — both blind readers independently derived the engine's answer and neither expected a
   penalty it omitted. Evidence, not proof.
6. **Coverage of this run** — how many scenarios, of how much of the award's surface. Say plainly that N
   scenarios verified is not the award verified: it is the handful of situations somebody thought to write,
   and the interactions nobody wrote a scenario for are exactly the ones this cannot see.

Append the findings to `.autofeature/awards/<CODE>-review.md` under a `## Behavioural verification —
<date>` heading rather than overwriting what is there.

## What this is not

It is a reading of real situations, not a proof. Two blind readers can share a blind spot on an unusual
interaction the way two people can, and the scenarios are authored, so the award's untested corners are
untested here too. An `engine_defect` with the clause quoted is strong enough to act on; a clean run is
evidence worth having, weighed alongside `award-verify`'s row-level pass and the human sign-off the review
pack calls for — not a substitute for either.
