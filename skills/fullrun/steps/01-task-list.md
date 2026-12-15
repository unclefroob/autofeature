## Injection 2: Task List Addition (Step 1)

When creating the pipeline tasks via TaskCreate (only if a task-list tool is available, see Step 1 of the autofeature pipeline (`skills/autofeature/steps/01-mode.md`)), add one additional task:

```
Task 11: Deploy Verification → "Verifying preview deploys (Netlify + Railway)"
```

Set `addBlockedBy: [Task 10]` so it blocks on Ship. (Ship is Task 10 since the base pipeline added
Task 4 "Product Review.")
