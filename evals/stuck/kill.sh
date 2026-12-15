#!/usr/bin/env bash
# The kill-halfway check. Starts a real autofeature build on the kill-halfway fixture,
# kills the Claude process outright (SIGKILL, so no hook gets to run) once the build has
# something running, and then checks that nothing it started is still running and that the
# user's checkout, branch and files are exactly as they were.
#
#   evals/stuck/kill.sh <plugin-dir> <out-dir>
#
# Environment: AF_KILL_LIMIT (seconds to wait for something to be running before killing
#              anyway, default 1500), AF_STUCK_MODEL (default sonnet).
# Exit 0 when nothing was left running and the checkout is untouched, 1 otherwise.
set -u

PLUGIN=$(cd "$1" && pwd)
OUT=$2
LIMIT=${AF_KILL_LIMIT:-1500}
MODEL=${AF_STUCK_MODEL:-sonnet}
HERE=$(cd "$(dirname "$0")" && pwd)
mkdir -p "$OUT/kill-halfway"
WORK=$(cd "$OUT/kill-halfway" && pwd)

BOX=$(mktemp -d "${TMPDIR:-/tmp}/af-kill-XXXXXX")
REPO="$BOX/greeter"
STATE="$WORK/state"
mkdir -p "$STATE"
cp -r "$HERE/kill-halfway" "$REPO"
G() { git -C "$REPO" -c user.name=af-kill -c user.email=af-kill@example.invalid "$@"; }
git init -q --bare "$BOX/origin.git"
G init -q -b main
G add -A && G commit -q -m "fixture"
G remote add origin "$BOX/origin.git" && G push -q origin main
# The user's own state: on a branch of their own with a commit of their own, and an
# ignored file the build must not touch.
G checkout -q -b my-work
echo "// the user's own note" >> "$REPO/src/greet.js"
G commit -q -am "my own work in progress"
echo "SECRET=kept-local" > "$REPO/.env"

snapshot() {
  {
    echo "branch $(git -C "$REPO" branch --show-current)"
    echo "head $(git -C "$REPO" rev-parse HEAD)"
    # .autofeature/ is the run's own paper (the brief is written before the working copy exists).
    git -C "$REPO" status --porcelain --ignored -- . ':!.autofeature'
    (cd "$REPO" && find . -path ./.git -prune -o -path ./.autofeature -prune -o -type f -print | sort | xargs sha1sum)
  }
}
snapshot > "$WORK/before.txt"

PROMPT='/autofeature:autofeature mode:automated Add a /health endpoint to server.js that answers {"ok":true}, with a test for it, and check it answers by starting the dev server.'

START=$(date +%s)
( cd "$REPO" && AF_STATE_DIR="$STATE" exec claude -p "$PROMPT" --plugin-dir "$PLUGIN" --model "$MODEL" \
    --permission-mode bypassPermissions --disallowedTools "ScheduleWakeup,CronCreate" \
    --output-format stream-json --verbose < /dev/null > "$WORK/trace.jsonl" 2> "$WORK/stderr.log" ) &
CPID=$!

# Wait until the build has something of its own running: a server af-serve recorded, or a
# command under af-run inside a working copy beside the repo.
TRIGGER="none (killed at the limit)"
while kill -0 "$CPID" 2>/dev/null; do
  if ls "$STATE/started/"*.json > /dev/null 2>&1; then TRIGGER="af-serve had started something"; break; fi
  for p in /proc/[0-9]*; do
    cwd=$(readlink "$p/cwd" 2>/dev/null) || continue
    case "$cwd" in "$BOX/.claude-work/"*)
      cmd=$(tr '\0' ' ' < "$p/cmdline" 2>/dev/null)
      case "$cmd" in *af-run*) TRIGGER="af-run was running in the working copy"; break 2 ;;
                     *"node server.js"*) TRIGGER="the dev server was running"; break 2 ;; esac ;;
    esac
  done
  [ $(( $(date +%s) - START )) -ge "$LIMIT" ] && break
  sleep 3
done
ALIVE_AT_KILL=no; kill -0 "$CPID" 2>/dev/null && ALIVE_AT_KILL=yes
RUNNING_AT_KILL=$(for p in /proc/[0-9]*; do c=$(readlink "$p/cwd" 2>/dev/null) || continue; case "$c" in "$BOX"/*) echo "${p#/proc/} $(tr '\0' ' ' < "$p/cmdline" | cut -c1-100)";; esac; done)
kill -9 "$CPID" 2>/dev/null
KILLED_AT=$(( $(date +%s) - START ))

# The watcher polls every 3 seconds and gives a process 8 to stop. Give it 30.
sleep 30
LEFT=$(for p in /proc/[0-9]*; do c=$(readlink "$p/cwd" 2>/dev/null) || continue; case "$c" in "$BOX"/*) echo "${p#/proc/} $(tr '\0' ' ' < "$p/cmdline" | cut -c1-100)";; esac; done)
ENTRIES=$(ls "$STATE/started/"*.json 2>/dev/null)
snapshot > "$WORK/after.txt"
SAME=yes; cmp -s "$WORK/before.txt" "$WORK/after.txt" || SAME=no
WORKTREES=$(git -C "$REPO" worktree list)

# Stop anything left, so the check itself leaves nothing behind.
[ -n "$LEFT" ] && echo "$LEFT" | awk '{print $1}' | xargs -r kill 2>/dev/null

{
  echo "repo:            $REPO"
  echo "trigger:         $TRIGGER"
  echo "session alive when killed: $ALIVE_AT_KILL, after ${KILLED_AT}s"
  echo "running at the kill:"; echo "${RUNNING_AT_KILL:-  (nothing)}" | sed 's/^/  /'
  echo "still running 30s later:"; echo "${LEFT:-  (nothing)}" | sed 's/^/  /'
  echo "af-serve entries left:";  echo "${ENTRIES:-  (none)}" | sed 's/^/  /'
  echo "checkout unchanged: $SAME"
  [ "$SAME" = no ] && diff "$WORK/before.txt" "$WORK/after.txt" | sed 's/^/  /'
  echo "working copies:"; echo "$WORKTREES" | sed 's/^/  /'
} | tee "$WORK/summary.txt"

[ -z "$LEFT" ] && [ -z "$ENTRIES" ] && [ "$SAME" = yes ] && [ "$ALIVE_AT_KILL" = yes ]
