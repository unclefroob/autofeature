## Step 7: Record the run — which there is currently nowhere to do

`award-verify` ends by calling `npm run verified -- <CODE>`, and that step exists because a verification
whose result lived only in a markdown file was invisible to `npm run closure`, which printed
`IMPLEMENTED` identically for a verified award and a never-verified one. The same argument applies here
with the same force, and **this command must not reuse that record**:

- `verification_run` records rows checked, defects found and defects real over `PREDICATE_TABLES`. This
  command checks no predicate and reads no `PREDICATE_TABLES` row for correctness. Writing 332 clauses
  into `--rows` would make `closure` print `correctness VERIFIED — 332 rows` for an award whose
  predicates nobody re-derived. That is the same lie the record was built to stop, wearing the record's
  own uniform.
- The staleness key is wrong in both directions. The predicate fingerprint hashes rule rows, so a
  variation that **adds a clause** to `fwc_clause` — the thing that most obviously invalidates a clause
  audit — does not move it at all, and an unrelated edit to a rule row moves it when the audit is still
  perfectly good.

So: do **not** call `npm run verified` from this command. Report the run, write it to the review file,
and say in the report, in one sentence, that this audit is recorded nowhere the tooling can see. That
sentence is the finding, and it should be uncomfortable to write, because it is the identical shape of
failure `verified.ts` was written to end.

What closing it properly would take, concretely, so this is a specification rather than a complaint:

- a `clause_audit_run` table alongside `verification_run` — `instrument_id`, `audited_at`,
  `award_fingerprint`, `git_commit`, `sections_audited`, `clauses_in_award`, `clauses_verdicted`,
  `gaps`, `mismodelled`, `report_path`, `note`;
- `award_fingerprint` hashed over `(fwc_clause.clause, fwc_clause.text)` for the award **plus**
  `(rule_coverage.clause, rule_coverage.status)` — the enumeration and the dispositions, which are what
  this command reads. Deliberately not `rule_coverage.note`, for the reason `predicateFingerprint`
  excludes `clause_text`: lengthening a note is what an audit asks for, and hashing it would mark an
  award stale for having acted on the report;
- `clauses_verdicted < clauses_in_award` recorded rather than rounded, so a partial run can never read
  as a whole one;
- a `scripts/clause-audit.ts` and an `"audited"` npm script with `verified.ts`'s read/write split — no
  arguments reads the state and must never write, arguments write it — and a third `closure` verdict
  line beside `coverage` and `correctness`.

Until that exists, say so. Do not invent a command to call.
