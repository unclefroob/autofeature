## Step 2: Transcribe the enumeration — HARD CHECKPOINT

(In `mode:unattended` the checks below run in full and the decisions go into the review pack. See Args in the main file.)

The two axes that cannot be derived mechanically. This is the artefact every
later check depends on, so getting it wrong is the only way the closure run can
lie to you.

Source is the **Commission's consolidated PDF** for the award, not the database,
not the fetched text, and not the HTML the fetcher parsed. Fetch it and read the
table of contents, then read each clause heading to count its parts.

Write `src/awards/<CODE>/enumeration.ts` in the shape `gap-axes.md` specifies,
with a header comment naming the compilation, the retrieval date and the URL.

Creating that directory has a side effect: the loader treats an award
directory without `rules.sql` as an **error**, deliberately, so every
`--award all` load between here and Step 6 would die. Write a stub
`rules.sql` alongside the enumeration, copied from the head of another award's
(`src/awards/MA000003/rules.sql`: the `BEGIN`, the deletes for this instrument,
the `COMMIT`) with a comment saying Step 6 replaces it. It inserts nothing, so
nothing downstream can mistake it for a mapping.

Cross-check the transcription two ways before presenting it:

```sql
-- Clauses the fetched text has that the transcription does not, and vice versa.
SELECT clause FROM fwc_clause WHERE award_code = '<CODE>' AND clause !~ '\.'
 ORDER BY clause;
```

A disagreement is information, not an error to smooth over. The PDF wins, and the
disagreement goes in the state file, because it usually means the fetcher lost
something.

**Stop and present to the user:** the clause list, the sub-clause counts, the
count of each, the source and compilation date, and any disagreement with the
fetched text. This is a checkpoint in `mode:automated` as well.
