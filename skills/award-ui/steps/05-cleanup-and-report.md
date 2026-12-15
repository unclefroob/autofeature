## Step 5: Clean up, every time

Delete the shifts the run created before reporting. A failed run that leaves
shifts behind poisons the next one: the second run's cases collide with the
first's rosters and start failing on consecutive-days and weekly-hours rules
that have nothing to do with them. Re-seeding also works and is slower.

Then stop whatever Step 1 started — only the ports that came back **DOWN** and got
launched by this run (stop each background task listed in `.autofeature/run-state/award-ui.started` with `TaskStop`, then check its port is closed). Leave every service that was already
up alone, `shiftos-mongo` included if it was already running. Do this even on a
failed or partial run — three `npm run dev`/`npm start` processes left resident is
the same class of leak as an un-stopped Gradle daemon, just node instead of the JVM.

## Step 6: Report

1. **UI defects** — the engine raised a finding and the screen did not show it,
   or showed a finding the engine did not raise. For each: the case id, the seed,
   the rule and clause, what `expect.mustShow` said, and what was on screen.
   These are the output. A missing breach is worse than a spurious one: a manager
   who sees nothing publishes the roster.
2. **Selector failures** — a control could not be found or driven. Not compliance
   findings. Fixing them usually means adding a `data-testid`, which is worth
   saying out loud since the app currently has none.
3. **Passed** — screen agreed with engine, split by `common` and `edge`, because
   passing every common case and no edge case is a different result from passing
   both.
4. **Coverage** — the seed, the count, and which rules were sampled. Say plainly
   which rules were NOT sampled this run: the generator picks from the award's
   rules, so a twelve-case run over twenty rules leaves most of them untouched,
   and a report that does not say so reads as the award having been UI-tested.

Append to `.autofeature/awards/<CODE>-review.md` under `## UI verification — <date>`.
