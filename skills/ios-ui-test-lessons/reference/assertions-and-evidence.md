# Assertions and evidence that pass for the wrong reason

### A permissive assertion can absorb a real defect

`identifier OR fallback` is tempting when you want a test to survive across
commits. It also means the test passes when the identifier is MISSING, which is
the exact thing you added the identifier to guarantee.

This happened: a register test written as "match the identifier, or fall back to
BEGINSWITH on the label" passed green while the identifier branch was false the
whole time. The fallback absorbed a genuine bug — a container identifier that had
overwritten every button's — and it stayed hidden for an hour until a later test
needed one of those buttons. Asserting the identifier ALONE would have surfaced
it immediately.

If you need commit-portability, assert both explicitly and say which matched, or
gate the fallback on a known-old SHA. Do not let `||` hide which half is true.

### Loose on wording, strict on provenance

Pin the SHAPE of a message, not its exact text — a copy edit should not read as a
regression. But do assert it came from the server rather than from a generic
client string, because that is the property you actually care about.

### Confirm WHICH screen you photographed, not just that it looks right

A tab can render its PARENT's chrome. Opening Chat's "System admin" segment still
shows ChatListView's header; `ChatSystemAdminView`'s own scaffold, with its own
colour pair, is one level further in — reached by opening an admin row. A
screenshot taken at the tab is seamless, correct, and about a different screen
than the one under test.

Nothing in such an image announces the mistake. It is not blurry or empty; it is
a clean picture of the wrong subject, and it confirms whatever you already
believed. So before a render counts as evidence, name the thing that makes the
screen identifiable — the title text, the specific colour, an identifier — and
check the capture actually contains it. "It looked right" is not a location.

### An assertion true in BOTH outcomes is worse than no assertion

This shape appeared six times in one regression pass, and twice the thing under
test never ran at all while the test reported success:

- asserting an announcement's TITLE, which the feed card also shows, so it passes
  whether or not the detail ever opened
- "no error text on screen", which is true of the dashboard too, so it cannot
  tell an opened Calendar from a tap that went nowhere
- `firstMatch` on "Notifications", which the drawer also carries
- a `print` in the no-match branch, so a run where nothing matched exercised
  nothing and still went green

That last one is not a weak test, it is an ANTI-test: it occupies the space a
real one would fill and reports success from it, most confidently on exactly the
days something is broken enough that nothing matches. Any no-match or
could-not-reach branch is an `XCTFail`, never a `print`.

The general fix is to key on something **structurally present and semantically
specific** — present regardless of seed data, and incapable of appearing unless
the thing under test happened. A section header that only one screen renders
qualifies. A title shown on both the list and the detail does not.

Compute such markers at RUNTIME where they are time-dependent. A hardcoded
month heading passes all week and fails on the 1st for nothing, and a false
FAILURE teaches people to ignore a suite just as effectively as a false pass.

Two of these were found only by re-reading suites that were already green, after
the anti-test framing made "no error text" read as the same defect in different
clothes. Nothing fails to prompt that; you have to go back.
