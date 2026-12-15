## Step 9: Ship

Follow `${CLAUDE_PLUGIN_ROOT}/adapted/feature-ship.md`. The branch
`award/<code-lowercase>` already exists from preflight; commits in the repo's
voice (they explain what was found, not what was typed), PR body carrying the
closure table and the refusal ledger. Attach the review pack.

Do not merge. An award mapping nobody read is worth less than no mapping at all.

## After it ships

The method keeps learning after an award is mapped, so a mapping is never
permanently verified. Two commands re-open it deliberately:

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
