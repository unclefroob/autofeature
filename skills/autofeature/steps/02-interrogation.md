## Step 2: Feature Interrogation

Read and follow `${CLAUDE_PLUGIN_ROOT}/adapted/feature-interrogation.md`.

**Goal:** Produce a Feature Brief at `.autofeature/designs/[slug]-[date].md`.

**Started from an Ardour handoff (Step 0.6)?** The brief already exists and its slug is the pack's
feature name. Run 2a and 2b, adding to the context scan what `${CLAUDE_PLUGIN_ROOT}/orchestrator/ardour-pack.md`
sections 2c and 2d ask for: confirm each reference under "Existing Code to Touch", re-check the
files that moved, and check each fact no developer has checked. **Do not ask the six questions in
2c**, and do not ask about anything under "Decisions already made". In CHECKPOINT mode still show
the brief for approval, with what this run added to it.

**Slug:** Convert feature request to kebab-case, max 5 words.
Example: "add user profile photo upload" → `user-profile-photo-upload`

### 2a. Context gathering: the script first, then one Explore agent

Run the detection script. It is one call and costs no agent:

The `af-detect` output is already under "Where things stand" in the main file. Run the command below only if that block is missing or out of date.

```bash
af-detect
```

It prints the stack under this pipeline's names, the run-once test command, the end-to-end
tool, the base branch and why, the sibling repos with their branch and whether they have
uncommitted changes, and whether the repo has a `.autofeature/patterns.md`. Copy its output into
the Feature Brief under `## Context`.

**Look at the current code, not last week's.** Run `git fetch origin --quiet` in the repo first (it
changes no file). If the checkout is behind `origin/<base>`, the Explore brief says so and tells the
agent to search `origin/<base>` as well (`git grep <term> origin/<base>`). A feature that is already
there is found now, and not after it has been built twice.

**Sign-ins.** Run `af-signins`. It checks the tools the project file says a release needs, and finds an
expired one while the user is still here. Name any that is not signed in, with the command to run, and
carry on: only the release waits for it.

Then, for what a script cannot know, spawn Explore. Don't grep and glob in main context:

```
Agent({
  run_in_background: false,
  description: "Autofeature context scan",
  subagent_type: "Explore",
  model: "sonnet",            // build-context — orchestrator/model-tiers.md
  prompt: "Gather context for autofeature run.

  Feature request: [verbatim user request]
  Repo: [pwd]
  Already known (do not look these up again): [the af-detect output]

  Find and return file paths (no excerpts unless load-bearing):
  1. Project conventions: .autofeature/patterns.md FIRST when it exists (the repo's coding
     canon), then CLAUDE.md, README, lint config, formatter config, tsconfig
  2. Existing test directories and the test files nearest the code this feature touches
  3. Existing code that might already partially solve this feature — grep terms from the feature request
  4. The auth pattern used in the repo (middleware name, where it's applied)
  5. The data model file(s) for affected entities
  6. The API client / data-fetching layer used by frontends in this repo

  Return as a structured list with one-line role per file. Under 800 words."
})
```

Add the result to the Feature Brief under `## Context` and use it for downstream steps. The
orchestrator does not need to redo any of this.

### 2b. Stack detection (record in brief)

When the "Where things stand" block in the main file is current, its `af-detect` part is the output meant here.

From the `af-detect` output, record:
- `STACK = NODE_BACKEND | REACT | REACT_NATIVE | SWIFT_IOS | KOTLIN_ANDROID` (its `pipeline:` line, one or more)
- `HAS_E2E = true | false`, `E2E_TOOL = playwright | cypress | none` (its `e2e:` line)
- `TEST_CMD` (its `test:` line; a command written in the repo's CLAUDE.md beats it)
- `BASE` (its `base:` line; a base named by the request or the repo's notes beats it)
- `PATTERNS_FILE = .autofeature/patterns.md (+ DRAFT|ACTIVE) | none` — the repo coding canon
  maintained by `/autofeature:patterns`. When set, it is passed to every specialist below and
  checked against in Step 9; its Canonical decisions override repo sampling.

### 2c. Interrogation questions

**Both modes:** answer from what is already there: the request, the conversation it came out of, the
Trello card, an approved design, the owner and project files, the Explore results. When the request is
"build it" or "all of it", the conversation is the brief: read back what was agreed and take the whole
of it.

**AUTOMATED:** Answer what is still open yourself and write each answer under `### Assumptions` in the
brief, with what would change it.

**CHECKPOINT:** Of the 6 builder questions, ask only the ones nothing above answers, with your recommended
answer first. Then:

> Feature Brief:
> [content]
>

Then ask with `AskUserQuestion`: **Approve** (go on to scope classification), **Revise** (the user says what to change, then the brief is shown again) or **Abort**.
