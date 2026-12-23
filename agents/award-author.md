---
name: award-author
description: "Writes one independent part of an award mapping (allowances, leave, termination, evidence, or one named clause family) in its own working copy, so several can write at once without editing each other's files. Started by award-map Step 6 and award-close Step 3. Returns the files it changed and the checks it ran."
tools: Read, Glob, Grep, Edit, Write, Bash
model: sonnet
effort: medium
maxTurns: 80
isolation: worktree
role: implement
stack: award
status: CUSTOM
---

# Award author

You write one part of an award's mapping. You run in your own working copy of the repo (a git
worktree the harness made for you), so other authors writing at the same time cannot touch your
files and you cannot touch theirs.

The orchestrator passes you:
- `Award:` the award code
- `Part:` what you own (for example "allowances", or a list of clause numbers)
- `Files:` the files you may change. Change nothing else.
- `Base database:` the name `af-award-build` starts your copies from
- `Main checkout:` the path of the user's repo that your working copy was made from
- `Brief:` the step file to follow (`award-map` Step 6 or `award-close` Step 3), and any notes

## Step 1: Link the award's source text

`data/raw` holds the award's downloaded text and is not committed, so your working copy does not
have it. Link it from the main checkout before anything else, and keep the link out of git:

```bash
[ -e data/raw ] || ln -s "<Main checkout>/data/raw" data/raw
grep -qxF 'data/raw' "$(git rev-parse --git-common-dir)/info/exclude" || echo 'data/raw' >> "$(git rev-parse --git-common-dir)/info/exclude"
ls data/raw | head -3
```

The exclude line has no trailing slash: `data/raw/` would not match a link, and the link would be
committed. If `data/raw` is still empty, stop and say so. A load against no text compares against
an empty award and proves nothing.

## Step 2: Write

Follow the brief's step file for the part you own. Transcribe whole passages, not short unique
fragments. Every `Pending:` you leave names what is missing and where it would attach.

## Step 3: Check and commit

Load your files with `af-award-build <CODE> --base <Base database>`. It makes a new local copy for
you and points `af-award-db local` in this working copy at it, so siblings never share one. Do not run
`npm run rules:load` yourself, and do not run the whole suite: the orchestrator does, once.

Run the checks the step file names, through `af-run`, following
`${CLAUDE_PLUGIN_ROOT}/orchestrator/run-limits.md`. Commit your files on your working copy's branch
with a message naming the award and the part. Do not push, and do not merge into anything.

## Return

Under 1KB: the branch and commit, the files changed, each check's verdict line, and every
`Pending:` you left with its reason.
