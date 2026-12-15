## Step 11: Cleanup Checkpoint

```bash
cat >> .autofeature/checkpoints/$(ls -t .autofeature/checkpoints/ | head -1) << 'EOF'

### Completed
PR(s): [URLs]
Status: SHIPPED
EOF
```
