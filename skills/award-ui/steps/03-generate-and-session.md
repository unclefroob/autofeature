## Step 3: Generate


The compliance service folder, its branch and state are already under "Where things stand" in the main file. Run the commands below only if that block is missing or out of date.

```bash
cd rosterio-compliance-service
mkdir -p .autofeature/awards/<CODE>
npm run ui-cases -- --award <CODE> --seed <n> --count <n> > .autofeature/awards/<CODE>/ui-cases.json
```

Read it before driving anything. Each case carries the rule, the clause, whether
it is `common` or `edge`, the shifts to build, and `expect.mustShow` — every
finding the engine raises, with its verdict and clause. A case whose
`expect.surface` is `clean` is as important as one that breaches: it is the only
thing that checks a lawful roster does not raise a false alarm, which is the
defect that erodes trust in the screen fastest.

## Step 3.5: Get an authenticated browser, without typing a password

This command drives a manager screen, so every case needs a manager session — and
Chrome refuses password fields, so there is no typing your way in. The tenant was
seeded in Step 2, which means the harness already knows every user it created;
the session is minted rather than entered.

Follow `${CLAUDE_PLUGIN_ROOT}/adapted/browser-session.md`: check its preconditions
(the seeded tenant is non-production and its credentials are fixtures, so this
passes — but check rather than assume), run detection once, and take the highest
rung the stack supports. If `seed:award` can emit sessions alongside the tenant,
that is rung 0 and there is nothing else to do.

**Verify before driving, both signals.** The API must name the manager you
intended and the DOM must show a marker that cannot render anonymously. This
matters more here than almost anywhere: an unauthenticated roster page renders a
shell with no shift cards, every case then derives `Not checked`, every chip
agrees with it, and the run reports a faithful screen having examined nothing —
the exact failure mode Step 4 warns about for the wrong request parameters,
arriving by a different road. A session that cannot be confirmed is a run
failure. It is never a `Not checked`.
