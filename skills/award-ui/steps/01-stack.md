## Step 1: The stack, and refusing to guess about it

Four things have to be up. Check each and say which is missing rather than
failing in the browser twenty minutes later:

```bash
for p in 27019 5112 3200 3000; do
  (exec 3<>/dev/tcp/127.0.0.1/$p) 2>/dev/null && echo "  $p up" || echo "  $p DOWN"
done
```

- **27019** — Mongo, the `shiftos-mongo` container. `podman start shiftos-mongo`.
- **5112** — shiftos-api. `npm run dev` in shiftos-api.
- **3200** — the compliance service. `npm run dev` in rosterio-compliance-service.
  Needed twice over: without it the roster renders "Not checked" on everything
  and every case fails for one reason, which looks like a catastrophe and is a
  missing process — and the seeder in Step 2 asks it what the award needs before
  it can build anybody.
- **3000** — shiftos-manager. `npm start`. Slow to boot.

Whichever ports came back **DOWN**, note them — those are the processes this run is
starting, and the only ones Step 5 is allowed to stop. A port already **up** belongs
to whatever the user was already running; never touch it. Start each one as its own Bash call with
`run_in_background: true`, and write down which background task belongs to which port in
`.autofeature/run-state/award-ui.started` (one `port task-id` line each, after `mkdir -p .autofeature/run-state`)
so Step 5 can read it back. Do not record the PID of `npm run ...`: that is npm's own process, and
killing it can leave the real server holding the port.

**Wait for each with a counted loop, never an open-ended one**, per `orchestrator/run-limits.md`
section 2 (a local server gets 2 minutes):

```bash
for i in $(seq 1 60); do (exec 3<>/dev/tcp/127.0.0.1/3000) 2>/dev/null && { echo READY; break; }; [ "$i" = 60 ] && echo "NOT READY after 60 checks"; sleep 2; done
```

If the port is still closed afterwards, read the last 30 lines of that process's output, stop what this
run started, and report it. Do not start a second copy on top of it.

The manager reads `REACT_APP_API_URL` from its `.env`, which points at 5112.
