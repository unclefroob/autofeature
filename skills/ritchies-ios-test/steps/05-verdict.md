## Step 5: The verdict

Exactly one of these, and never a warmer one than the evidence supports:

| Verdict | Means |
|---|---|
| `built + simulator-verified` | Compiled, tests ran, and the flows were driven on a simulator. |
| `built + tests green` | Compiled and the unit tests ran. Nothing was driven. |
| `compile-checked only` | A type-check ran. Say what could not be caught — `swiftc -typecheck` is blind to the project file, so an added file that is not in the target still "passes". |
| `never compiled` | No compiler ran. The default until proven otherwise. |

Report which SHA the verdict applies to. A verdict silently inherited by later commits is how
"tested" ends up attached to code nobody built.
