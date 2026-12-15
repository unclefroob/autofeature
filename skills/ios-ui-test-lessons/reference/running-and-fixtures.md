# Running, filtering and test state

### Invoke tests individually

Batching several `-only-testing:` flags into one `xcodebuild` makes them all fail
fast at the first navigation step, even on an idle machine. Cause unknown, not
guessed at. Individually each takes 22-28s and passes.

### A test filter matching the FILE name can match zero tests

The suite names inside a file often differ from the filename. Zero tests run
reads exactly like zero failures. Always report the actual count.

### A test that must WRITE to build its own precondition needs the path checked first

Most tests can guard on preconditions before the first write. One shape cannot:
a stale-state test has to CREATE the state it then invalidates, so its setup is
itself a write.

That test is the one that leaves debris when a later step fails, and it did —
twice, on the same test, on a shared environment. Structure it to verify the
whole path is reachable BEFORE writing anything: confirm the approve endpoint
answers, then propose. Otherwise every downstream bug costs a manual cleanup.

### A suite that passes once and lies afterwards

Completing a task is a one-way move, so a completion test passes for its author
and then fails forever with something that reads like a product defect — on a
suite whose whole purpose is telling those apart. Reset the fixture over the API
first.

Put the reset in a NAMED METHOD, not `setUp`: `setUp` runs before every test in
the class, so it would reset the state immediately before the read-back test
that exists to verify it — passing on run one, failing on run two, for a reason
with nothing to do with the app. Say so in a comment, or the next person moves
it back, reasonably, because `setUp` is where a reset belongs.

Then run the suite TWICE, so the reset path is exercised rather than intended.
