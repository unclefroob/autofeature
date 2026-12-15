## Step 1: Push first, always

The Mac pulls from GitHub. It cannot see your working tree. So:

1. Commit and push the branch.
2. Note the **exact SHA**. Every message you send about this work names that SHA.

A brief that says "the latest code" against a Mac that pulled ten minutes ago produces a green build
of the wrong commit, which is worse than no build at all.
