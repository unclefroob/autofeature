---
name: ritchies-ios-test
description: |
  Build and test a Ritchies iOS change on a real simulator, from a machine that cannot compile Swift. Use it whenever an iOS change needs a compile or a simulator run: the only route to a compiler is a Claude session on the Mac, so this skill drives that hand-off and ends with an honest verdict — "built and simulator-verified", "compiled only", or "never compiled" — never inflating one into another.
argument-hint: "[<what changed / Trello #>]"
model: sonnet
allowed-tools:
  - Bash
  - Read
  - Grep
  - Glob
  - ListAgents
  - SendMessage
  - AskUserQuestion
  - Skill
---

**Models.** Every agent this command spawns names its model and passes `run_in_background: false`, per `${CLAUDE_PLUGIN_ROOT}/orchestrator/model-tiers.md`. Fable is used only when the user asks for it (`model: fable`, plain words such as "use fable", or `agents-model: fable` in their owner file). If your environment says you are running on a Fable model, say once: "This session is on Fable, so the orchestration follows Fable after this turn. Agents stay on Sonnet and Opus." Then carry on.

# Ritchies — iOS build & simulator test

`ritchies-mobile` cannot be compiled on the Linux box this skill usually runs from. There is no Xcode,
no `xcodebuild`, no simulator. Every claim about iOS therefore comes from somewhere else, and the
whole point of this skill is to make that somewhere else reliable and to keep the reporting honest.

**The cardinal rule:** never describe iOS work as tested unless a compiler and a simulator actually
ran. "It follows the same pattern as the file next to it" is not evidence. Say
`never compiled` and move on — an accurate gap is worth more than a confident guess.

---


## Drive the feature. A compile is not a test.

The Mac session's time is the scarcest resource in this pipeline, so spend it on
the feature that was just built BEFORE any regression suite. Re-running settled
suites while the new feature has never had a screen opened is the failure this
section exists to prevent, and it has happened: twelve instrumented suites re-run
over already-verified cards, while that day's feature went undriven on every
client.

Send the Mac session, in this order:
1. **compile** — demand the result before anything else;
2. **drive the new feature** — every screen, every state, the writes confirmed
   against the API rather than the screen;
3. the existing suites;
4. regression elsewhere, only if something suggests risk.

**Never gate 2 on a deployed API.** The Mac has every repo. A local API is about
two minutes of work: `af-ritchies-stack up --api-only --feature <slug>` starts the
in-memory Mongo and the API with every setting in place and waits for them (2-minute
deadline from `orchestrator/run-limits.md` section 2; what it sets and why is in
Step 8 of `/autofeature:ritchies`, `skills/ritchies/steps/08-verification.md`), and `af-ritchies-stack down` ends the run. The simulator is
pointed at it with the launch
argument `-api_base_url http://127.0.0.1:3100` — `APIConfig` reads that
UserDefaults key first, so no rebuild, and the simulator reaches the host's
localhost directly.

If a capability key is new, the feature is INVISIBLE until `catalog:sync` runs.
Read `GET /api/me/permissions` before looking at a screen, so an absent tile is
diagnosed rather than guessed at.

## Plugin files

This command's step files are in `${CLAUDE_SKILL_DIR}/steps/`.

## Where things stand

Collected as this command loaded, for the folder it was started in. If the target repo is a
different folder, or something has changed since, run `af-context ritchies <folder>` again and trust
that instead.

```!
af-context ritchies 2>/dev/null || echo "(af-context did not run. Collect these facts in the first step.)"
```

## Settings

Set per user with `/plugin configure autofeature`. A value that still shows as a `${user_config...}`
placeholder has not been set: use the fallback beside it. Refer to these by name in the steps and
never paste a placeholder into a shell command.

| Setting | Value | Fallback when unset |
|---------|-------|---------------------|
| Mac session name | `${user_config.mac_session_name}` | pick by machine name as Step 2 says |

## Steps

Read a step's file when that step starts, not before, and follow it to its end before opening the
next. After the conversation has been summarised, re-read the file for the step you are on before
doing anything else.

**`--steps`.** If the arguments are exactly `--steps`, print the table below and stop. Read nothing
else and run nothing.

| Step | What it does | File |
|------|--------------|------|
| 0 | Do you already have the answer? | `steps/00-already-answered.md` |
| 1 | Push first, always. **Commits and pushes the branch.** | `steps/01-push.md` |
| 2 | Find a Mac, by machine, not by project | `steps/02-find-a-mac.md` |
| 3 | The brief: demand the TEST build, not the compile | `steps/03-brief.md` |
| 4 | The simulator pass, never by controlling the screen | `steps/04-simulator-pass.md` |
| 5 | The verdict, never warmer than the evidence | `steps/05-verdict.md` |

---

## Traps that have actually cost hours

These lessons are now the skill `autofeature:ios-ui-test-lessons` (`${CLAUDE_PLUGIN_ROOT}/skills/ios-ui-test-lessons/`), so the session that writes the tests can load them. When a failure needs diagnosing, read its index and then the one file that matches.

---

## Learnings this skill exists to encode

- **A project-named session is not a machine.** Match on hardware in the name, or ask.
- **Cross-session delivery can fail silently in both directions.** Reports sent may never arrive.
  The deadline for a reply from the Mac session is **20 minutes** from the message that asked for
  the compile result (`orchestrator/run-limits.md` section 2), counted from the send time, not
  judged by feel. When it passes with nothing received, treat the channel as dead: do not resend
  in a loop (one nudge at most, and only if something about the brief changed), tell the user
  plainly that nothing has been received and what the verdict stands at (`never compiled`, or
  `compile-checked only` if a type-check ran), and offer the fallback: they can run the three
  commands themselves with a `!` prefix and the output lands directly in the conversation.
- **Never write down a peer's result you have not received.** If the user asks whether it passed and
  nothing has arrived, the answer is "nothing has reached me", not a plausible summary.
- **Check the house pattern before flagging a risk.** Actor-isolation on an `@Observable` store looks
  alarming and is usually already settled elsewhere in the repo — `ChatStore` is `@MainActor` +
  `@Observable`, held as `@State private var store = ChatStore()`, with `nonisolated static` pure
  helpers. Matching it is correct; "fixing" it is not.
- **XcodeGen means new files need no project edit** (`sources: - path: Ritchies`), but `xcodegen`
  must run before building.
- **A test filter matching the FILENAME can match zero tests.** The suite names live inside the file
  and often differ from it. Zero tests run reads exactly like zero failures.
- **UIKit is a real import.** A file building `UIScrollView`/`UIImageView` that compiles only because
  PDFKit dragged UIKit in is one refactor away from breaking. Import it explicitly.
- **Screen control is not testing.** Clicking coordinates fails silently when it lands on the wrong
  element, so a mis-driven pass and a real pass are indistinguishable in the report. `simctl` for the
  device, XCUITest for the UI, screenshots for evidence only — and if an element cannot be addressed
  by name, add an accessibility identifier rather than reaching for the pointer.
- **When waiting on a deploy, check something that should ALREADY work.** A watch
  that only polls the endpoint it wants cannot tell "not deployed yet" from
  "service is down" — both are non-200, and it will sit there reporting progress
  about a dead service. Poll login (or any known-good route) alongside the thing
  you are waiting for. The wait is counted and ends at 10 minutes (`orchestrator/run-limits.md`
  section 2), then you report. This was found the hard way: a green deploy, a watch
  patiently waiting, and the whole API 503 for several minutes.
- **Deployment is not a merge.** A client feature calling a new endpoint is untestable until the API
  is actually deployed. Probe it: an existing route unauthenticated returns **401**, a route that
  isn't there returns **404**. That is the cheapest deploy check there is.
