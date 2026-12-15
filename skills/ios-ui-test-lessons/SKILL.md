---
name: ios-ui-test-lessons
description: |
  Hard-won lessons for writing and debugging iOS simulator UI tests (XCUITest): failures that name the wrong cause, taps that do not land, assertions that pass for the wrong reason, filters that run zero tests. Load it when writing, running or debugging an iOS simulator UI test, or when reading a failure from one.
argument-hint: "(no arguments)"
---

# iOS UI test lessons

Each of these was paid for once. None is guessable from the failure message.

| Lesson | Read it when | File |
|--------|--------------|------|
| A failure almost never names its cause | a failure names something that looks fine; a swallowed tap reports at the next assertion | `reference/finding-the-cause.md` |
| "Not hittable" is at least THREE conditions, not one | an element exists but is not hittable | `reference/taps-and-hittability.md` |
| The iOS "Save Password?" dialog — dismiss it from the WAIT, not after sign-in | several unrelated elements report non-hittable at once, after sign-in | `reference/taps-and-hittability.md` |
| Do not poll `waitForExistence` in a hittability loop | a wait loop busy-spins on `waitForExistence` | `reference/taps-and-hittability.md` |
| Invoke tests individually | several `-only-testing:` flags all fail fast at the first navigation step | `reference/running-and-fixtures.md` |
| A test filter matching the FILE name can match zero tests | a filtered run reports zero tests, or zero failures | `reference/running-and-fixtures.md` |
| Make failures say what IS on screen | a timeout and a wrong value fail the same assertion | `reference/finding-the-cause.md` |
| Never infer an HTTP verb | "Route not found" on a route you have watched work | `reference/finding-the-cause.md` |
| A test that must WRITE to build its own precondition needs the path checked first | a stale-state test's setup is itself a write, or leaves debris | `reference/running-and-fixtures.md` |
| A permissive assertion can absorb a real defect | an assertion matches `identifier OR fallback` | `reference/assertions-and-evidence.md` |
| An identifier on a container can REPLACE its child's | a button's own identifier has vanished inside a row | `reference/taps-and-hittability.md` |
| Loose on wording, strict on provenance | asserting on the text of a server message | `reference/assertions-and-evidence.md` |
| Confirm WHICH screen you photographed, not just that it looks right | a screenshot is your evidence; a tab renders its parent's chrome | `reference/assertions-and-evidence.md` |
| An assertion true in BOTH outcomes is worse than no assertion | a test passes whether or not the thing under test ran | `reference/assertions-and-evidence.md` |
| A suite that passes once and lies afterwards | a suite passes on run one and fails on run two | `reference/running-and-fixtures.md` |
| A zero from an instrument that cannot produce the event is not a finding | a run counts zero events, such as zero refresh requests | `reference/finding-the-cause.md` |
| Pulling open an overscroll needs a press-drag-and-HOLD | photographing an overscroll gap that springs back | `reference/taps-and-hittability.md` |

Read the file for the lesson that matches what you are seeing. Do not read them all.
