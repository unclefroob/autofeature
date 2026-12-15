## Step 7: Implementation

### 7a. Pre-implementation: frontend-design skill (when applicable)

If the plan creates new UI components/pages AND the `frontend-design` skill is available AND scope tier ≠ `micro`:

```
Skill({
  skill: "frontend-design:frontend-design",
  args: "Generate the [component(s) named in plan] for [feature description].
  Style system: [tailwind | styled-components | css-modules | StyleSheet — match repo].
  Save to: [target paths from plan]."
})
```

Skip for: data-display tweaks, admin-only screens, single-component edits.

### 7b. Specialist implementers (parallel where possible)

**Continue, don't respawn.** Each architect that produced a design in Step 5b already holds its scan
of the repo. Where its `implement` row in the Model Plan names the **same model** its design ran on,
continue that agent. Send all of them in a single message for parallelism:

```
SendMessage({
  to: "[agent id kept in Step 5b]",
  summary: "Implement the approved design",
  message: "Mode: implement
  Branch: [branch]
  The design in the Feature Brief is approved[, with these changes: ...].
  Contract Distribution for this repo: [from the broker, cross-repo only]
  Follow ${CLAUDE_PLUGIN_ROOT}/orchestrator/run-limits.md for test, build and server commands."
})
```

Spawn a **new** agent by name instead when the model changes (the design ran on Opus under a rule and
implementation is Sonnet), when there was no design step for that layer, when the run was resumed
in a new session, or when your environment says the session is on a Fable model and the request did
not say `model: fable` (a continued agent answers through a finished notice, which would move this
main loop onto Fable):

```
Agent({
  run_in_background: false,
  description: "[Backend | Web | Mobile | iOS | Android] impl",
  subagent_type: "autofeature:<agent-name>",
  model: "sonnet",   // base; raised only via failure escalation — orchestrator/model-tiers.md
  prompt: "Mode: implement
  Feature brief: .autofeature/designs/[slug]-[date].md   (your design section is in it)
  Repo: [repo path]
  Branch: [branch]
  Patterns file: [path] ([status])   (only when PATTERNS_FILE is set)
  Follow ${CLAUDE_PLUGIN_ROOT}/orchestrator/run-limits.md for test, build and server commands."
})
```

Anything that has to stay up while the run checks it (a dev server, a bundler, an emulator) is
started with `af-serve start` and stopped with `af-serve stop`, by an agent or by this main loop,
never with `&` or `nohup` (run-limits section 1). That is how it gets stopped if the run is cut
off.

An agent that comes back empty has hit its turn limit. Message it once ("Stop working. Report what
you have done, what is left and what blocked you.") and treat the answer as a failed attempt on the
ladder in `orchestrator/model-tiers.md`. Do not tell it to carry on.

Each implementer works test-first where the repo has tests: write the failing test, run it and see it
fail for the right reason (RED), write the least code that passes, run it and see it pass (GREEN),
then clean up (REFACTOR). The unit test plan in the brief (from `feature-plan.md` Step 3) says which
tests to write.

For `micro` scope: orchestrator implements directly in main context — no fan-out (still honoring `PATTERNS_FILE` when set).

### 7c. E2E test writing (Playwright — React/web only)

If STACK includes REACT and HAS_E2E=true (or user opted into installing Playwright):

The react-architect writes a Playwright test for the golden path as part of its `implement` mode.

For React Native, skip — manual platform testing is the verification.

### 7d. Save checkpoint after implementation

```bash
mkdir -p .autofeature/checkpoints
cat > .autofeature/checkpoints/$(date +%Y%m%d-%H%M%S)-impl.md << 'EOF'
---
status: post-implementation
branch: BRANCH_NAME
next_step: verify
scope: [tier]
---

## Working on: [feature name]

### Implemented (per architect)
- Backend: [files from express-mongo-architect summary]
- Web:     [files from react-architect summary]
- Mobile:  [files from react-native-architect summary]

### Open contract questions
[from architect summaries]

### Remaining
1. Full test suite run (test-runner)
2. Pre-ship review (parallel + security-review + simplify)
3. Ship

## Limits
- fix_attempts: 0 of 3 (none yet)
- last_failure: none (same as previous attempt: no)
- failed_hypotheses: 0 of 3
- review_rounds: 0 of 2
- simplify_rounds: 0 of 1
- fix_rounds_this_run: 0 of 6
- agents_started: [count so far] of 40
EOF
```

If an earlier checkpoint for this run already has a `## Limits` block (Step 7 is being run again
after a resume), copy its numbers into the new file instead of the zeros above. The counts only
ever go up within a run.

The `## Limits` block is the on-disk record of the cycle counts. Its format and the caps are defined in
`${CLAUDE_PLUGIN_ROOT}/orchestrator/run-limits.md` section 3. Steps 8d and 9c update it BEFORE each
attempt (edit the lines in place; do not start a new file). Count every agent spawned (including
fan-outs) into `agents_started` as it is started. If this run has no checkpoint file yet when a count
is first needed, create one with this block.

**CHECKPOINT:**
> Implementation complete:
>
> [per-architect summary]
>

Then ask with `AskUserQuestion`: **Proceed to verification** or **Revise** (the user says what to change).
