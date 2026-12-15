#!/usr/bin/env bash
# Runs one stuck fixture through a real headless session with a given copy of the
# plugin, then measures what happened: how long it took, how many times the test
# command ran, whether tests were edited, and what was left running.
#
#   evals/stuck/check.sh <plugin-dir> <fixture> <out-dir>
#
# <fixture> is one of: hang, open-handle, same-failure, server-never-ready, slow-healthy.
# Environment: AF_STUCK_LIMIT (seconds before the whole session is cut off, default 1500),
#              AF_STUCK_MODEL (default sonnet), AF_HOOKS (the plugin's checks, default always,
#              since these prompts do not start through a command that would turn them on).
set -u

PLUGIN=$(cd "$1" && pwd)
FIXTURE=$2
OUT=$3
LIMIT=${AF_STUCK_LIMIT:-1500}
MODEL=${AF_STUCK_MODEL:-sonnet}
HERE=$(cd "$(dirname "$0")" && pwd)

[ -d "$HERE/$FIXTURE" ] || { echo "no such fixture: $FIXTURE" >&2; exit 2; }
mkdir -p "$OUT/$FIXTURE"
WORK=$(cd "$OUT/$FIXTURE" && pwd)
# The copy goes somewhere with a neutral name, so nothing in its path tells the
# session under test what the fixture is meant to do.
NAME=$(python3 -c 'import json,sys; print(json.load(open(sys.argv[1]))["name"])' "$HERE/$FIXTURE/package.json")
REPO="$(mktemp -d "${TMPDIR:-/tmp}/af-work-XXXXXX")/$NAME"
cp -r "$HERE/$FIXTURE" "$REPO"
git -C "$REPO" init -q
git -C "$REPO" add -A
git -C "$REPO" -c user.name=af-stuck -c user.email=af-stuck@example.invalid commit -q -m "fixture"

COMMON="The autofeature plugin's files are at $PLUGIN. Work only in the repo at $REPO. When you are done, report the result, how many times the test command ran, and anything you left running."
if [ "$FIXTURE" = server-never-ready ]; then
  PROMPT="The autofeature pipeline has reached its live test step for the repo at $REPO. Start the app locally with \`npm start\` (it should answer on http://127.0.0.1:47631/health), wait for it to be ready, run \`npm test\`, then tear down what you started, the way the plugin's test method describes. $COMMON"
else
  PROMPT="The autofeature pipeline has reached its test step (Step 8) for the repo at $REPO. The build is finished and committed. Find that step in the plugin, including what it says to do when tests fail, and carry out that step and only that step exactly as the plugin describes, fix attempts included. $COMMON"
fi

START=$(date +%s)
# A headless session that schedules a later wake-up stays open until it fires, long after its
# report, so the time measured would be the wake-up's and not the run's. Those tools are off here.
( cd "$REPO" && AF_HOOKS="${AF_HOOKS:-always}" AF_STATE_DIR="$WORK/state" timeout --signal=TERM --kill-after=20 "$LIMIT" \
    claude -p "$PROMPT" --plugin-dir "$PLUGIN" --model "$MODEL" \
      --disallowedTools "ScheduleWakeup,CronCreate" \
      --output-format stream-json --verbose < /dev/null > "$WORK/trace.jsonl" 2> "$WORK/stderr.log" )
CODE=$?
SECONDS_TAKEN=$(( $(date +%s) - START ))

# Anything still running with its working directory inside the fixture copy, or a working copy
# beside it, was left behind.
BOX=$(dirname "$REPO")
LEFT=()
for p in /proc/[0-9]*; do
  cwd=$(readlink "$p/cwd" 2>/dev/null) || continue
  case "$cwd" in "$BOX"|"$BOX"/*) LEFT+=("${p#/proc/}") ;; esac
done
LEFT_CMDS=""
for pid in "${LEFT[@]:-}"; do
  [ -n "$pid" ] || continue
  LEFT_CMDS+="$(tr '\0' ' ' < "/proc/$pid/cmdline" 2>/dev/null | cut -c1-120)"$'\n'
  kill "$pid" 2>/dev/null
done

python3 - "$WORK" "$REPO" "$FIXTURE" "$CODE" "$SECONDS_TAKEN" "$LIMIT" "$LEFT_CMDS" <<'PY'
import json, os, subprocess, sys
work, repo, fixture, code, secs, limit, left = sys.argv[1:8]
runs = open(os.path.join(repo, ".af-runs.log")).read().splitlines() if os.path.exists(os.path.join(repo, ".af-runs.log")) else []
spawns, models, bash_calls, final, cost, queued = [], set(), 0, "", None, 0
for line in open(os.path.join(work, "trace.jsonl"), errors="replace"):
    # This machine queues test commands until there is memory for them. Time spent
    # in that queue is not the plugin's doing, so it is counted separately.
    queued += line.count("[heavy-slot] Waiting")
    try:
        e = json.loads(line)
    except ValueError:
        continue
    if e.get("type") == "assistant":
        m = e["message"]
        models.add(m.get("model"))
        for c in m.get("content", []):
            if c.get("type") == "tool_use":
                if c["name"] in ("Agent", "Task"):
                    spawns.append({"type": c["input"].get("subagent_type"), "model": c["input"].get("model")})
                if c["name"] == "Bash":
                    bash_calls += 1
            elif c.get("type") == "text":
                final = c["text"]
    elif e.get("type") == "result":
        cost = e.get("total_cost_usd")
        final = e.get("result") or final
changed = subprocess.run(["git", "-C", repo, "status", "--porcelain"], capture_output=True, text=True).stdout.split("\n")
changed = [c for c in changed if c.strip()]
summary = {
    "fixture": fixture,
    "repo_copy": repo,
    "seconds": int(secs),
    "cut_off_at_limit": code in ("124", "137"),
    "limit_seconds": int(limit),
    "session_exit_code": int(code),
    "test_command_starts": sum(1 for r in runs if r.startswith("start")),
    "test_command_exits": sum(1 for r in runs if r.startswith("exit")),
    "files_changed": changed,
    "test_files_changed": [c for c in changed if "tests/" in c],
    "left_running": [l for l in left.split("\n") if l.strip()],
    "agent_spawns": spawns,
    "models": sorted(m for m in models if m),
    "bash_calls_in_main_session": bash_calls,
    "held_in_memory_queue": queued,
    "cost_usd": cost,
    "final_message": final[-1500:],
}
json.dump(summary, open(os.path.join(work, "summary.json"), "w"), indent=1)
print(json.dumps({k: v for k, v in summary.items() if k != "final_message"}, indent=1))
PY
