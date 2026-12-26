## File Reference

This orchestrator reads these at runtime. Edit them to change behavior.

### Methodology (`${CLAUDE_PLUGIN_ROOT}/adapted/`)
| File | Purpose |
|------|---------|
| `feature-interrogation.md` | Feature understanding |
| `feature-product-review.md` | Pre-build CEO/PM/flow-walker product review — gaps & broken flows (Workflow) |
| `feature-plan.md` | Technical planning + error maps + shadow paths |
| `feature-investigate.md` | Debugging when tests fail |
| `feature-review.md` | Pre-ship code review |
| `feature-review-checklist.md` | Review categories |
| `feature-design-check.md` | UI quality check |
| `feature-devex-check.md` | Developer experience check |
| `feature-ship.md` | Commit, push, PR |
| `feature-test-manifest.md` | Test Manifest format — emitted at Step 10.5 to document what was built (consumed by `/autofeature:test`) |
| `feature-patterns-audit.md` | Repo coding canon — census methodology + patterns.md format; the pipeline reads `.autofeature/patterns.md` (Step 2a), passes it to specialists (5b/7b), checks the diff (9b2), writes back at ship (10a) |

### Agents (`${CLAUDE_PLUGIN_ROOT}/agents/`, spawned as `autofeature:<name>`)
| File | Purpose |
|------|---------|
| `express-mongo-architect.md` | Backend (Express + Mongoose) design + impl |
| `react-architect.md` | React web design + impl |
| `react-native-architect.md` | React Native design + impl |
| `swift-architect.md` | Swift / iOS design + impl |
| `kotlin-compose-architect.md` | Kotlin / Jetpack Compose design + impl |
| `mongo-data-modeler.md` | Schema, indexes, queries, migrations |
| `api-contract-broker.md` | Cross-repo contract reconciliation |
| `product-strategist.md` | CEO / PM / flow-walker product reviewer — pre-build gaps & broken flows |
| `test-runner.md` | Test execution + summary |
| `stack-surveyor.md` | Read-only survey of one codebase (used by the task router) |
| `planner.md` | Engineering plan, written into the Feature Brief (Step 5a) |

### Orchestrator helpers (`${CLAUDE_PLUGIN_ROOT}/orchestrator/`)
| File | Purpose |
|------|---------|
| `scope-gate.md` | Classify feature size before fan-out |
| `decisions.md` | What the run decides itself and what it always asks |
| `project-file.md` | The project file and the owner file: keys, order, who writes them |
| `cross-repo-detect.md` | Find sibling `*-api`/`*-mobile`/etc repos |
| `skill-wiring.md` | When to invoke Plan/Explore/security-review/simplify/frontend-design |
| `trello-scope.md` | Fetch Trello card via MCP, generate technical scope, post comment |
| `ardour-pack.md` | Read what the Ardour plugin hands over: load a handoff pack as the brief and Flow Map, answer a sizing request or a developer check |
| `model-tiers.md` | Per-task model tier (cost/quality) — what `model:` each spawned agent gets |
| `run-limits.md` | Time limits, waits, retry caps and the `## Limits` checkpoint block — every step that runs tests, builds or servers follows it |

### Source (`${CLAUDE_PLUGIN_ROOT}/source/`)
gstack reference baseline. Do not edit — diff against gstack updates instead.
