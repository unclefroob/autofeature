## Step 6: Create Feature Branch(es)

For the primary repo:

```bash
BASE=<base branch>   # written out: the `base:` line of `af-detect --online` (feature-ship.md, "Base branch")
git fetch origin $BASE
git checkout $BASE
git pull origin $BASE
BRANCH="feature/[slug]"
git checkout -b "$BRANCH"
echo "Branch created: $BRANCH"
```

For cross-repo coordination, repeat in each sibling repo listed in `.autofeature/coordination.md`. Skip dirty siblings (already filtered in Step 4) — surface them again if any are dirty:

> Sibling [name] is dirty. Skipping — handle separately. Continuing with: [remaining list]
