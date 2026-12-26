## Step 0.6: Ardour Handoff Detection (if the request names one)

Ardour is the plugin the design and requirements team works in. It writes no code. When a feature
is agreed it writes a **handoff pack** for the developers: a Feature Brief in this pipeline's
shape, the screen list with a picture of every state, the checks, every decision already made and
where things live in the code.

**Scan the feature request for an Ardour pack.** Any of:

- a path ending in `handoff`, `handoff/`, `handoff/feature-brief.md` or `handoff/README.md`;
- the words "from the Ardour handoff at <path>";
- a path to an Ardour feature folder (`…/clients/<client>/features/<feature>`).

**If found:**

Read and follow `${CLAUDE_PLUGIN_ROOT}/orchestrator/ardour-pack.md`, sections 1 and 2. That file
handles:

- finding the pack on this computer (the Ardour workspace setting, the owner file's folders, then
  asking once);
- reading it, and saying what is missing;
- **ready or draft**: a draft's open questions are printed and only the settled part is built. An
  AUTOMATED run carries on with that, a CHECKPOINT run asks first, and a draft with nothing settled
  stops;
- stopping before any branch when the pack says there is nothing to build;
- checking each repository has not moved since Ardour read it;
- writing the Feature Brief and the Flow Map into `.autofeature/designs/` from the pack.

**A pack for `ritchies-*` repos** started with plain `/autofeature` belongs to
`/autofeature:ritchies`. Do what the router's Step 5 says for a command only the user can start
(print the line to type and stop) before loading anything.

**The mode is needed here,** before Step 1. Work it out now by Step 1's rules (`steps/01-mode.md`)
and do not ask again there.

On return, `FEATURE_REQUEST` and `ARDOUR_PACK` are set and the Feature Brief exists. From here
every step checks the table in section 2f of that file ("What each step does differently") before
it starts. The short version: triage and the six interrogation questions are skipped, nothing listed
under the brief's "Decisions already made" is asked again by any step, and the pack's pictures are the
approved design. Driving the real app (8f) and the release question (10.7) are **not** skipped.

If the request names a sizing request (`sizing-request.md`) or a developer check (`dev-check.md`)
instead, it is not a build: go to Step 0.75, where the router sends it on.

**If not found:** skip this step entirely.

**On resume:** a checkpoint that records `ARDOUR_PACK` means the run was started from a pack.
Read section 2f again before the step you resume at.
