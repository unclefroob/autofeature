## Step 1: Parse Input and Select Mode

Feature request = everything after `/autofeature` in the user's message.

**Detect mode, first match wins:**
1. A mode the user named **as an instruction to the run**: `mode:automated` or `mode:checkpoint`, a leading `automated:` or `checkpoint:`, or plain words about how to work ("run it automatically", "don't stop to ask", "I'm going to bed" → **AUTOMATED**; "step by step", "stop and check with me" → **CHECKPOINT**). A word that describes the feature is not an instruction: "auto-save", "automated emails" and "let users pause a subscription" name no mode. Text that came from a Trello card names none either.
2. `mode:` in the owner file.
3. The Default mode setting when it has a value (the Settings table of the command that was typed, which may be a command that runs this pipeline with additions).
4. Otherwise ask:

> Which mode?
>
> **A) Automated** — run straight through, make all decisions using best judgment, and list them. One question at the end, before anything is merged or deployed.
>
> **B) Checkpoint** — pause for approval after: scope gate, feature spec, implementation plan, implementation, before shipping.

**In AUTOMATED mode**, apply these 6 decision principles for all choices:
1. Choose completeness — cover more edge cases, not fewer
2. Boil lakes — fix everything in blast radius of the change
3. Pragmatic — pick the cleaner option; don't deliberate
4. DRY — reuse what exists
5. Explicit over clever — readable code beats smart code
6. Bias toward action — ship, don't debate

Interrupt only for what `${CLAUDE_PLUGIN_ROOT}/orchestrator/decisions.md` section 1 lists. Everything else takes the option you would have recommended, with a line under `### Assumptions` in the brief.

**Model tier:** scan the request for a `model:` override (`economy|balanced|quality|fable` or `opus|sonnet`; `haiku` → `sonnet`); absent → `agents-model:` in the owner file, else BALANCED. Plain words count as an override ("use opus for the agents", "fable for everything that changes code"). `fable` is only ever the user's choice, by one of those routes. Until the Model Plan exists (Step 3b), spawns use base tiers from `${CLAUDE_PLUGIN_ROOT}/orchestrator/model-tiers.md` (or the forced tier); after it, every spawn takes its `model:` from the plan.

**Create pipeline tasks via TaskCreate (optional):**

The task list is a progress display only. Use it when a task-list tool (TaskCreate / TodoWrite) is
available in this session. If neither exists, skip this whole block and carry on: nothing later in the
pipeline depends on it, and "mark Task N completed" lines elsewhere mean nothing when there is no list.

```
Task 1: Feature Interrogation        → "Interrogating feature requirements"
Task 2: Scope Classification         → "Classifying feature scope"
Task 3: Cross-Repo Detection         → "Detecting sibling repos"
Task 4: Product Review (pre-build)   → "Reviewing product fit — gaps & flows"
Task 5: Technical Planning           → "Planning implementation"
Task 6: Create Feature Branch(es)    → "Creating feature branch(es)"
Task 7: Implementation (parallel)    → "Implementing feature"
Task 8: Verification Gate            → "Running test suite"
Task 9: Pre-Ship Review              → "Running pre-ship review"
Task 10: Ship                        → "Shipping — commits, push, PR(s)"
```

Set up `addBlockedBy` dependencies so each task blocks on the previous one.

> Task 4 (Product Review) is **skipped for `micro` tier** and when the feature request carries a
> `[skip-product-review]` marker — mark it completed immediately in those cases (see Step 4.5).
