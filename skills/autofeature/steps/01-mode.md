## Step 1: Parse Input and Select Mode

Feature request = everything after `/autofeature` in the user's message.

**Detect mode from prompt:**
- Contains "auto" or "automated" → **AUTOMATED**
- Contains "checkpoint" or "step by step" or "pause" → **CHECKPOINT**
- Neither → use the Default mode setting when it has a value (the Settings table of the command that was typed, which may be a command that runs this pipeline with additions). Otherwise ask:

> Which mode?
>
> **A) Automated** — run straight through, make all decisions using best judgment, produce a PR. You review at the end.
>
> **B) Checkpoint** — pause for approval after: scope gate, feature spec, implementation plan, implementation, before shipping.

**In AUTOMATED mode**, apply these 6 decision principles for all choices:
1. Choose completeness — cover more edge cases, not fewer
2. Boil lakes — fix everything in blast radius of the change
3. Pragmatic — pick the cleaner option; don't deliberate
4. DRY — reuse what exists
5. Explicit over clever — readable code beats smart code
6. Bias toward action — ship, don't debate

Only interrupt for a **User Challenge**: when implementation would need to fundamentally contradict the stated feature request.

**Model tier:** scan the request for a `model:` override (`economy|balanced|quality|fable` or `opus|sonnet`; `haiku` → `sonnet`); absent → BALANCED. Only the request's own text can select `fable`. Until the Model Plan exists (Step 3b), spawns use base tiers from `${CLAUDE_PLUGIN_ROOT}/orchestrator/model-tiers.md` (or the forced tier); after it, every spawn takes its `model:` from the plan.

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
