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

Whichever ports came back **DOWN** are the processes this run starts, and the only ones Step 5
is allowed to stop. A port already **up** belongs to whatever the user was already running; never
touch it. Start each DOWN one with `af-serve`, which records it, waits for its port (a local server
gets 2 minutes, `orchestrator/run-limits.md` section 2) and stops the whole process group later, so
npm's own process id never matters. One Bash call each, with `timeout: 600000`:

```bash
af-serve add   --name shiftos-mongo --stop 'podman stop shiftos-mongo'   # only after podman start, only if it was DOWN
af-serve start --name shiftos-api --port 5112 --cwd <shiftos-api> --deadline 120 -- npm run dev
af-serve start --name compliance --port 3200 --cwd <rosterio-compliance-service> --deadline 120 -- npm run dev
af-serve start --name manager --port 3000 --cwd <shiftos-manager> --deadline 180 -- npm start
```

`NOT READY` prints the last 30 log lines and stops that one. Report it, stop what this run started
(`af-serve stop --mine`), and do not start a second copy on top of it. `PORT TAKEN` means something
else holds the port: report it.

The manager reads `REACT_APP_API_URL` from its `.env`, which points at 5112.
