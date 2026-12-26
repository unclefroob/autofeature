## Step 9: Ship

Follow `${CLAUDE_PLUGIN_ROOT}/adapted/feature-ship.md`. The branch
`award/<code-lowercase>` already exists from preflight; commits in the repo's
voice (they explain what was found, not what was typed), PR body carrying the
closure table and the refusal ledger. Attach the review pack.

One pull request per repo that changed (engine, app, manager), each naming the others and the order
they go out in: engine, then app, then manager. An older engine ignores fields it does not know, so
that order leaves nothing broken in between.

Do not merge by yourself. An award mapping nobody read is worth less than no mapping at all. End the step by
asking with `AskUserQuestion`: **Leave them for me to read** (recommended for a new award) or **Merge them now**.
The yes covers these pull requests and nothing in Step 9.5.

## After it ships

The method keeps learning after an award is mapped, so a mapping is never
permanently verified. Run `af-award-compare` for every award already shipped too:
this one is now something they can be compared with, and what it does better they
may be missing. Two commands re-open an award deliberately:

- **`/autofeature:award-audit <CODE>`** — read-only, against the principles as
  they stand today rather than when the award was mapped. Run it when a principle
  changes, and on every previously-shipped award, not only the new one.
- **`/autofeature:award-drift <CODE>`** — when the Commission publishes new
  figures or a variation.

Neither edits anything. Both produce a decision for a person.

**Shipping accounted-but-not-implemented leaves a backlog, and the backlog has
its own command.** `/autofeature:award-close <CODE>` drives `Pending:` to zero on
an award already read: it repairs the ledger until the count is real, orders the
work by which gaps under-pay rather than by clause number, and guards every other
award's priced output while it builds. Use it rather than `resume` — `resume` is
for a mapping still in flight, and it assumes Steps 0 to 5 are yet to happen.
