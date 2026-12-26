#!/usr/bin/env python3
"""hooks.py: self-test for hooks/af-hook.

    python3 evals/checks/hooks.py

Feeds JSON payloads to the hook as a subprocess, with the state folder in a temp folder and
stub af-serve and af-test-diff scripts (found through AF_HOOK_BIN) that write their arguments
to a file and print canned output. Needs no network and no model. Every behaviour is checked
both ways: once where the thing must happen and once where it must not.

Prints `ok   <name>` or `FAIL <name>: why` per check and exits 1 if any failed.
"""
import importlib.machinery
import importlib.util
import json
import os
import shutil
import subprocess
import sys
import tempfile
import time

HERE = os.path.dirname(os.path.abspath(__file__))
HOOK = os.path.normpath(os.path.join(HERE, "..", "..", "hooks", "af-hook"))
HOOKS_JSON = os.path.normpath(os.path.join(HERE, "..", "..", "hooks", "hooks.json"))

STUB_SERVE = r'''#!/usr/bin/env python3
import json, os, sys
with open(os.environ["STUB_CALLS"], "a") as f:
    f.write(json.dumps(["af-serve"] + sys.argv[1:]) + "\n")
if sys.argv[1:2] == ["list"]:
    print("af-serve: api  process  pid=1234  port=3100  mine")
'''

STUB_DIFF = r'''#!/usr/bin/env python3
import json, os, sys
with open(os.environ["STUB_CALLS"], "a") as f:
    f.write(json.dumps(["af-test-diff"] + sys.argv[1:]) + "\n")
src = os.environ.get("STUB_DIFF_OUT")
if src and os.path.exists(src):
    data = open(src).read()
    print(data)
    sys.exit(1 if json.loads(data).get("findings") else 0)
print(json.dumps({"base": "abc1234", "findings": []}))
'''

FAILED = []
TMP = tempfile.mkdtemp(prefix="af-hook-test-")
STATE = os.path.join(TMP, "state")
BIN = os.path.join(TMP, "bin")
CALLS = os.path.join(TMP, "calls.jsonl")
DIFF_OUT = os.path.join(TMP, "diff.json")
COUNTER = [0]


def check(name, ok, why=""):
    if ok:
        print("ok   %s" % name)
    else:
        FAILED.append(name)
        print("FAIL %s: %s" % (name, why or "expectation not met"))


def setup():
    os.makedirs(BIN)
    for name, body in (("af-serve", STUB_SERVE), ("af-test-diff", STUB_DIFF)):
        p = os.path.join(BIN, name)
        with open(p, "w") as f:
            f.write(body)
        os.chmod(p, 0o755)


def base_env(scope=None):
    env = {k: v for k, v in os.environ.items()
           if k.lower() not in ("claude_plugin_option_hooks", "claude_plugin_option_checks", "af_hooks")}
    env.update(AF_OWNER_FILE=os.path.join(TMP, "no-owner.md"), AF_STATE_DIR=STATE, AF_HOOK_BIN=BIN, STUB_CALLS=CALLS, STUB_DIFF_OUT=DIFF_OUT)
    if scope:
        env["AF_HOOKS"] = scope
    return env


def hook(payload, scope=None, env=None, raw=None):
    """Run the hook once. Returns (exit code, stdout, seconds)."""
    data = raw if raw is not None else json.dumps(payload)
    t = time.time()
    r = subprocess.run([HOOK], input=data.encode(), stdout=subprocess.PIPE,
                       stderr=subprocess.PIPE, env=env or base_env(scope), timeout=30)
    return r.returncode, r.stdout.decode(), time.time() - t


def new_session():
    COUNTER[0] += 1
    return "sess-%d" % COUNTER[0]


def ev(sid, event, **kw):
    p = {"session_id": sid, "hook_event_name": event, "cwd": TMP,
         "transcript_path": os.path.join(TMP, "none.jsonl"), "permission_mode": "default"}
    p.update(kw)
    return p


def start_run(sid, prompt="/autofeature:do fix the thing", scope=None):
    hook(ev(sid, "UserPromptSubmit", prompt=prompt), scope)


def spawn(sid, scope=None, **ti):
    ti.setdefault("prompt", "do it")
    ti.setdefault("description", "x")
    return hook(ev(sid, "PreToolUse", tool_name="Agent", tool_input=ti), scope)[1]


def bash_pre(sid, cmd, scope=None):
    return hook(ev(sid, "PreToolUse", tool_name="Bash", tool_input={"command": cmd}), scope)[1]


def bash_ok(sid, cmd, stdout="", scope=None, **kw):
    hook(ev(sid, "PostToolUse", tool_name="Bash", tool_input={"command": cmd},
            tool_response={"stdout": stdout, "stderr": ""}, **kw), scope)


def bash_fail(sid, cmd, error, scope=None):
    hook(ev(sid, "PostToolUseFailure", tool_name="Bash", tool_input={"command": cmd}, error=error), scope)


def edit(sid, path):
    hook(ev(sid, "PostToolUse", tool_name="Edit", tool_input={"file_path": path},
            tool_response={}))


def stop(sid, msg, event="Stop", scope=None, **kw):
    return hook(ev(sid, event, last_assistant_message=msg, stop_hook_active=False, **kw), scope)[1]


def denied(out):
    try:
        return json.loads(out)["hookSpecificOutput"]["permissionDecision"] == "deny"
    except (ValueError, KeyError, TypeError):
        return False


def blocked(out):
    try:
        return json.loads(out)["decision"] == "block"
    except (ValueError, KeyError, TypeError):
        return False


def calls():
    try:
        with open(CALLS) as f:
            return [json.loads(l) for l in f if l.strip()]
    except OSError:
        return []


def reset_calls():
    if os.path.exists(CALLS):
        os.remove(CALLS)


def state_of(sid):
    with open(os.path.join(STATE, "sessions", sid + ".json")) as f:
        return json.load(f)


# ----------------------------------------------------------------------------- checks

def test_files():
    with open(HOOKS_JSON) as f:
        cfg = json.load(f)["hooks"]
    want = {"SessionStart": None, "UserPromptSubmit": None, "PreToolUse": "Agent|Bash|Skill",
            "PostToolUse": "Bash|Edit|Write|NotebookEdit|Read|Skill|Agent|EnterWorktree",
            "PostToolUseFailure": "Bash", "SubagentStop": None, "Stop": None,
            "PreCompact": None, "SessionEnd": None}
    bad = [e for e, m in want.items() if e not in cfg or cfg[e][0].get("matcher") != m]
    check("hooks.json names every event with the right matcher", not bad, "wrong: %s" % bad)
    cmds = {h["command"] for e in cfg.values() for g in e for h in g["hooks"]}
    check("hooks.json runs af-hook from the plugin root",
          cmds == {'"${CLAUDE_PLUGIN_ROOT}/hooks/af-hook"'}, str(cmds))
    check("af-hook is executable", os.access(HOOK, os.X_OK))


def test_claim_matcher():
    loader = importlib.machinery.SourceFileLoader("af_hook", HOOK)
    spec = importlib.util.spec_from_loader("af_hook", loader)
    mod = importlib.util.module_from_spec(spec)
    loader.exec_module(mod)
    claims = [
        "All tests pass.",
        "Result: PASS, 42 passed, 0 failed",
        "**Result:** PASS\n\nAdded the endpoint and its route.",
        "Done. The new suite is green and the branch is pushed.",
        "Implemented the filter. Tests are now passing (118 total).",
        "Ran af-run --kind tests: 42 passed, 0 failed in 12 s.",
        "Fixed the date bug in roster.ts; all the tests pass now.",
        "The test passed after the retry was removed.",
    ]
    not_claims = [
        "The tests were not run.",
        "I could not run the tests because the database is down.",
        "The tests should pass once the server is up.",
        "Make sure the tests pass before you merge.",
        "Tests are failing in auth.spec.ts, 3 failed.",
        "I didn't get the tests passing yet.",
        "Run it again to confirm the tests pass.",
        "Will the tests pass if I remove the mock?",
        "The suite will be green until the fixture changes.",
        "Result: FAIL, 40 passed, 2 failed",
        "Wrote the endpoint and its handler. No test run happened.",
        "",
    ]
    for s in claims:
        check("claim counted: %r" % s[:50], mod.claims_pass(s))
    for s in not_claims:
        check("not a claim: %r" % s[:50], not mod.claims_pass(s))
    for cmd, want in (("npm test", True), ("npx jest src/a.test.ts", True), ("pytest -q", True),
                      ("af-run --kind tests -- npm run test", True), ("go test ./...", True),
                      ("./gradlew testDebugUnitTest", True), ("cargo test", True),
                      ("grep -r jest src", False), ("git log --grep pytest", False),
                      ("echo npm test", False), ("npm install", False), ("af-run --kind build -- make", False),
                      ("cd /w && af-run --kind tests -- npm test", True),
                      ("git commit -m 'fix' && npm test", True),
                      ("cd /w && cat > plan.md <<'EOF'\nrun npm test here\nEOF\necho done", False),
                      ("cat > f <<-\"END\"\n\taf-run --kind tests -- npm test\n\tEND", False)):
        check("test run detection %r -> %s" % (cmd, want), mod.is_test_run(cmd) == want)
    check("a .md file is not code", not mod.is_code("/r/docs/notes.md"))
    check("a file under .autofeature is not code", not mod.is_code("/r/.autofeature/plan.json"))
    check("a .ts file is code", mod.is_code("/r/src/a.ts"))


def test_spawn_guard():
    sid = new_session()
    start_run(sid)
    check("spawn with no model in a run: denied", denied(spawn(sid)))
    other = new_session()
    check("spawn with no model outside a run (runs): allowed", spawn(other) == "")
    check("spawn with no model outside a run (always): denied", denied(spawn(other, scope="always")))
    check("spawn with no model in a run (off): allowed", spawn(sid, scope="off") == "")
    env = base_env()
    env["CLAUDE_PLUGIN_OPTION_CHECKS"] = "always"
    out = hook(ev(other, "PreToolUse", tool_name="Agent", tool_input={"prompt": "x"}), env=env)[1]
    check("plugin option hooks=always is read: denied", denied(out))
    check("spawn with model sonnet in a run: allowed", spawn(sid, model="sonnet") == "")
    check("autofeature:test-runner with no model: allowed",
          spawn(sid, subagent_type="autofeature:test-runner") == "")
    check("general-purpose with no model: denied", denied(spawn(sid, subagent_type="general-purpose")))
    check("Fable spawn in a run that did not ask: denied", denied(spawn(sid, model="fable")))
    check("Fable via autofeature agent in a run that did not ask: denied",
          denied(spawn(sid, model="Fable", subagent_type="autofeature:planner")))
    fsid = new_session()
    start_run(fsid, "/autofeature:do model: fable build the thing")
    check("Fable spawn in a run started with model: fable: allowed", spawn(fsid, model="fable") == "")
    lsid = new_session()
    start_run(lsid)
    hook(ev(lsid, "UserPromptSubmit", prompt="ok, use model: Fable for this one"))
    check("a later prompt with model: fable allows Fable", spawn(lsid, model="fable") == "")
    ssid = new_session()
    hook(ev(ssid, "PreToolUse", tool_name="Skill", tool_input={"skill": "autofeature:review"}))
    check("an autofeature skill marks the run", denied(spawn(ssid)))
    nsid = new_session()
    hook(ev(nsid, "PreToolUse", tool_name="Skill", tool_input={"skill": "simplify"}))
    check("another skill does not mark a run", spawn(nsid) == "")


def test_fable_words():
    for words in ("no questions, model: fable", "No rush, use fable", "don't ask me again, use fable",
                  "use fable for all subagents making code changes", "Use Fable", "fable for the agents please",
                  "run every agent on fable"):
        sid = new_session()
        hook(ev(sid, "UserPromptSubmit", prompt=words))
        start_run(sid)
        check("plain words, said before the run, allow Fable: %r" % words, spawn(sid, model="fable") == "")
    for words in ("don't use fable for this", "why did it use fable", "never use fable for agents",
                  "is this session on fable", "write a fable for kids"):
        sid = new_session()
        start_run(sid)
        hook(ev(sid, "UserPromptSubmit", prompt=words))
        check("not asking for Fable: %r" % words, denied(spawn(sid, model="fable")))
    sid = new_session()
    start_run(sid, "/autofeature:do model: fable build it")
    hook(ev(sid, "UserPromptSubmit", prompt="stop, do not use fable any more"))
    check("taking it back stops Fable", denied(spawn(sid, model="fable")))
    hook(ev(sid, "UserPromptSubmit", prompt="use fable"))
    hook(ev(sid, "UserPromptSubmit", prompt="use opus for the agents"))
    check("naming another model later stops Fable", denied(spawn(sid, model="fable")))
    sid = new_session()
    start_run(sid)
    for value, want in (("fable", False), ("quality", True)):
        env = base_env()
        env["AF_OWNER_FILE"] = os.path.join(TMP, "owner-%s.md" % value)
        with open(env["AF_OWNER_FILE"], "w") as f:
            f.write("# Owner\n\n- agents-model: %s\n" % value)
        out = hook(ev(sid, "PreToolUse", tool_name="Agent", tool_input={"prompt": "x", "model": "fable"}), env=env)[1]
        check("agents-model: %s in the owner file: Fable %s" % (value, "denied" if want else "allowed"), denied(out) == want)


def test_shell_edits():
    sid = new_session()
    start_run(sid)
    bash_ok(sid, "npm test")
    bash_ok(sid, "cat > notes.md <<'EOF'\nx\nEOF")
    bash_ok(sid, "grep -n foo src/a.ts > out.txt; python3 -c \"print(open('src/a.ts').read())\"")
    for cmd in ("git show origin/main:src/a.ts > \"$TMPDIR/old.ts\"", "npm run report > report.html",
                "python3 -c \"import sys;s=open('src/a.ts').read();sys.stdout.write(s)\"",
                "python3 - <<'EOF'\ns=open('src/a.ts').read()\nopen('out.json','w').write(s)\nEOF",
                "gh pr create --body \"moved x > src/app.ts\"", "cat > n.md <<'EOF'\n<code>src/app.ts</code>\nx > src/b.ts\nEOF",
                "sed -n 1,5p src/a.ts", "git apply --check x.patch", "cp src/a.ts /tmp/a.ts", "echo it's"):
        bash_ok(sid, cmd)
        check("not a code edit: %r" % cmd[:50], not blocked(stop(sid, "All tests pass.")))
    for cmd in ("sed -i 's|a|b|' src/a.ts", "perl -pi -e 's/a/b/' src/a.kt", "cp other.ts src/a.ts", "git apply x.patch",
                "python3 - <<'EOF'\nfor p in ('src/a.ts','src/b.ts'):\n    s=open(p).read()\n    open(p,'w').write(s)\nEOF",
                "python3 - <<'EOF'\np='/w/src/a.ts'; s=open(p).read()\ns=s.replace('a','b'); open(p,'w').write(s)\nEOF",
                "node -e \"fs.writeFileSync('src/a.ts', x)\"",
                "cat > src/a.ts <<'EOF'\nx\nEOF", "sed -i '' 's/a/b/' src/a.swift",
                "python3 - <<'EOF'\np='x'\nopen('src/a.kt','w').write(p)\nEOF"):
        sid = new_session()
        start_run(sid)
        bash_ok(sid, "npm test")
        bash_ok(sid, cmd)
        check("a shell edit after the tests counts: %r" % cmd[:24], blocked(stop(sid, "All tests pass.")))
        bash_ok(sid, cmd + "\nnpm test")
        check("an edit and a test run in one command is fine: %r" % cmd[:24], not blocked(stop(sid, "All tests pass.")))


def test_ship_claims():
    loader = importlib.machinery.SourceFileLoader("af_hook2", HOOK)
    spec = importlib.util.spec_from_loader("af_hook2", loader)
    mod = importlib.util.module_from_spec(spec)
    loader.exec_module(mod)
    for text, want in (
            ("Merged to main.", "merged"), ("The pull request is merged into `main`.", "merged"),
            ("Deployed to dev.", "live"), ("Released 2.4.0 to TestFlight.", "live"), ("It is now live.", "live"),
            ("Nothing is merged to main or deployed to dev.", None), ("It is ready to be deployed to dev.", None),
            ("Not merged to main.", None), ("Shall I say it is live?", None),
            ("When it is merged to main the site deploys.", None), ("You merged that to main last week.", None),
            ("It will be released to the store on Monday.", None), ("I merged the two lists.", None),
            ("Photos are uploaded to S3 through the new route.", None), ("The lock is released on unmount.", None),
            ("The form is submitted on blur.", None), ("Search results are live.", None), ("It is live data.", None),
            ("Uploaded build 41 to TestFlight.", "live"), ("The site is live.", "live"),
            ("The old version was deployed to dev.", None), ("Opened the pull request.", None)):
        check("ship claim %r -> %s" % (text[:44], want), mod.claims_shipped(text) == want, str(mod.claims_shipped(text)))
    sid = new_session()
    start_run(sid)
    check("merged with nothing behind it: sent back", blocked(stop(sid, "Merged to main.")))
    check("the same claim is sent back once only", not blocked(stop(sid, "Merged to main.")))
    sid = new_session()
    start_run(sid)
    bash_ok(sid, "gh pr merge 12 --squash")
    check("merged after gh pr merge: accepted", not blocked(stop(sid, "Merged to main.")))
    bash_ok(sid, "cd /w && git push origin main && curl -s http://127.0.0.1:3000/health")
    hook(ev(sid, "PostToolUse", tool_name="mcp__x__navigate", tool_input={"url": "http://localhost:3000/"}, tool_response={}))
    check("live after only a push and this machine's own address: sent back", blocked(stop(sid, "Deployed to dev and it is live.")))
    sid = new_session()
    start_run(sid)
    bash_ok(sid, "cat > n.md <<'EOF'\ncurl it later\nEOF")
    check("a command only written into a file is not a look", blocked(stop(sid, "It is now live.")))
    sid = new_session()
    start_run(sid)
    bash_ok(sid, "curl -sS -o /dev/null https://dev.example.com/health")
    check("live after looking: accepted", not blocked(stop(sid, "It is now live.")))
    sid = new_session()
    start_run(sid)
    hook(ev(sid, "PostToolUse", tool_name="mcp__railway__list-deployments", tool_input={}, tool_response=[]))
    check("live after a hosting connector: accepted", not blocked(stop(sid, "Deployed to production.")))
    sid = new_session()
    start_run(sid)
    bash_ok(sid, "git fetch origin && gh pr create --base main --title x")
    check("a fetch and opening the pull request do not show a merge", blocked(stop(sid, "Merged to main.")))
    sid = new_session()
    start_run(sid)
    hook(ev(sid, "PostToolUse", tool_name="mcp__x__navigate", tool_input={"url": "https://dev.example.com/"}, tool_response={}))
    check("live after opening the real address: accepted", not blocked(stop(sid, "The site is live.")))
    sid = new_session()
    start_run(sid, "/autofeature:review")
    check("a command that only reports is not checked", not blocked(stop(sid, "The app is live.")))
    sid = new_session()
    check("outside a run: not checked", not blocked(stop(sid, "Merged to main.")))


def test_run_ends():
    def compact(sid, cwd):
        return (hook(ev(sid, "PreCompact", trigger="auto", cwd=cwd))[1],
                hook(ev(sid, "SessionStart", source="compact", cwd=cwd))[1])

    def folder(name):
        d = os.path.join(TMP, name)
        os.makedirs(d)
        return d
    sid, d = new_session(), folder("audit")
    start_run(sid, "/autofeature:product-review")
    check("an audit still working is in progress", all(compact(sid, d)))
    stop(sid, "Here is the report.")
    hook(ev(sid, "UserPromptSubmit", prompt="<task-notification>done</task-notification>"))
    check("a finished notice does not end it", all(compact(sid, d)))
    stop(sid, "Here is the report.")
    hook(ev(sid, "UserPromptSubmit", prompt="thanks, now look at something else"))
    d2 = folder("audit-after")
    check("the user moving on ends an audit", compact(sid, d2) == ("", "") and not os.listdir(d2))
    check("the checks stay on after it ends", denied(spawn(sid)))

    sid, d = new_session(), folder("grows")
    start_run(sid, "/autofeature:do build everything")
    hook(ev(sid, "PreToolUse", tool_name="Skill",
            tool_input={"skill": "autofeature:autofeature", "args": "triaged: build everything"}))
    hook(ev(sid, "PreToolUse", tool_name="Skill", tool_input={"skill": "autofeature:patterns", "args": "check"}))
    stop(sid, "Which one?")
    hook(ev(sid, "UserPromptSubmit", prompt="the first"))
    check("a build that calls its own reviews stays a build", all(compact(sid, d)))
    check("and is named as the build", state_of(sid)["run"]["command"] == "autofeature:autofeature", str(state_of(sid)["run"]))
    bash_ok(sid, "cat x.md | grep 'Status: SHIPPED'")
    check("reading the word SHIPPED ends nothing", all(compact(sid, d)))
    bash_ok(sid, "cat >> .autofeature/checkpoints/a.md << 'EOF'\n\nStatus: SHIPPED\nEOF")
    check("writing Status: SHIPPED ends the build", compact(sid, d) == ("", ""))
    start_run(sid, "/autofeature build the next one")
    check("a new command starts a new run", all(compact(sid, d)))

    sid, d = new_session(), folder("stale")
    start_run(sid, "/autofeature build it")
    path = os.path.join(STATE, "sessions", sid + ".json")
    with open(path) as f:
        st = json.load(f)
    st["run"]["at"] = st["run"]["since"] = int(time.time()) - 13 * 3600
    with open(path, "w") as f:
        json.dump(st, f)
    check("a run untouched for 13 hours is over", compact(sid, d) == ("", ""))


def test_checkpoint_kept_out_of_git():
    d = os.path.join(TMP, "gitrepo")
    os.makedirs(d)
    subprocess.run(["git", "init", "-q", d], check=True)
    sid = new_session()
    start_run(sid, "/autofeature build it")
    for _ in range(2):
        hook(ev(sid, "PreCompact", trigger="auto", cwd=d))
    out = subprocess.run(["git", "-C", d, "status", "--porcelain", "-uall"], capture_output=True, text=True).stdout
    with open(os.path.join(d, ".git", "info", "exclude")) as f:
        n = f.read().count("/.autofeature/checkpoints/")
    check("the plugin's checkpoint does not show up as a new file", out == "" and n == 1, "%r, %d lines" % (out, n))


def transcript(model):
    p = os.path.join(TMP, "t-%s.jsonl" % model)
    lines = [
        {"type": "user", "message": {"role": "user", "content": "hi"}},
        {"type": "assistant", "message": {"model": "claude-sonnet-4-6", "role": "assistant"}},
        {"type": "assistant", "message": {"model": model, "role": "assistant"}},
        {"type": "user", "message": {"role": "user", "content": "the model was claude-fable"}},
    ]
    with open(p, "w") as f:
        f.write("\n".join(json.dumps(l, separators=(",", ":")) for l in lines) + "\n")
    return p


def test_fork():
    sid = new_session()
    start_run(sid)
    ti = {"subagent_type": "fork", "prompt": "x"}
    out = hook(ev(sid, "PreToolUse", tool_name="Agent", tool_input=ti,
                  transcript_path=transcript("claude-fable-5")))[1]
    check("fork on a Fable session: denied", denied(out))
    out = hook(ev(sid, "PreToolUse", tool_name="Agent", tool_input=ti,
                  transcript_path=transcript("claude-sonnet-4-6")))[1]
    check("fork on a Sonnet session: allowed", out == "")
    out = hook(ev(sid, "PreToolUse", tool_name="Agent", tool_input=ti,
                  transcript_path=os.path.join(TMP, "missing.jsonl")))[1]
    check("fork with an unreadable transcript: allowed", out == "")


def test_breaker():
    cmd = "npm  run lint "
    sid = new_session()
    start_run(sid)
    for _ in range(3):
        bash_fail(sid, cmd, "Exit code 2\nerror at line 41 in build 0x7f3a9b2c1d")
    check("same command, same failure 3 times: 4th denied", denied(bash_pre(sid, "npm run lint")))
    other = new_session()
    for _ in range(3):
        bash_fail(other, cmd, "Exit code 2\nerror at line 41")
    check("same failures outside a run (runs): not denied", bash_pre(other, cmd) == "")
    check("same failures outside a run (always): denied", denied(bash_pre(other, cmd, scope="always")))

    sid2 = new_session()
    start_run(sid2)
    for err in ("cannot find module a", "syntax error in b", "type error in c"):
        bash_fail(sid2, cmd, "Exit code 1\n" + err)
    check("3 failures with different errors: allowed", bash_pre(sid2, cmd) == "")

    sid3 = new_session()
    start_run(sid3)
    bash_fail(sid3, cmd, "Exit code 1\nboom")
    bash_fail(sid3, cmd, "Exit code 1\nboom")
    bash_ok(sid3, cmd)
    bash_fail(sid3, cmd, "Exit code 1\nboom")
    bash_fail(sid3, cmd, "Exit code 1\nboom")
    check("2 failures, a success, 2 failures: allowed", bash_pre(sid3, cmd) == "")
    bash_fail(sid3, cmd, "Exit code 1\nboom")
    check("then a 3rd failure in a row: denied", denied(bash_pre(sid3, cmd)))
    hook(ev(sid3, "UserPromptSubmit", prompt="I restarted the database, try again"))
    check("after a new user prompt: allowed", bash_pre(sid3, cmd) == "")


def test_tests_pass():
    sid = new_session()
    start_run(sid)
    check("'All tests pass' with no test run: blocked", blocked(stop(sid, "Done. All tests pass.")))
    check("no claim with no test run: not blocked", stop(sid, "Done. I added the route.") == "")
    bash_ok(sid, "af-run --kind tests -- npm test")
    check("after a passing test run: not blocked", stop(sid, "Done. All tests pass.") == "")
    edit(sid, "/r/docs/notes.md")
    check("after a run then a .md edit: not blocked", stop(sid, "Done. All tests pass.") == "")
    edit(sid, "/r/src/roster.ts")
    out = stop(sid, "Done. All tests pass.")
    check("after a run then a code edit: blocked, naming the file",
          blocked(out) and "roster.ts" in out, out)
    out = hook(ev(sid, "Stop", last_assistant_message="All tests pass.", stop_hook_active=True))[1]
    check("with stop_hook_active: not blocked", out == "")
    check("'I could not run the tests': not blocked", stop(sid, "I could not run the tests.") == "")
    check("'should pass once the server is up': not blocked",
          stop(sid, "The tests should pass once the server is up.") == "")
    check("SubagentStop claiming a pass after a code edit: blocked",
          blocked(stop(sid, "Result: PASS, 42 passed, 0 failed", event="SubagentStop",
                       agent_id="a1", agent_type="autofeature:test-runner")))

    fsid = new_session()
    start_run(fsid)
    bash_fail(fsid, "npx vitest run", "Exit code 1\n3 failed")
    out = stop(fsid, "All tests pass.")
    check("last run failed: blocked", blocked(out) and "failed" in out, out)
    bash_ok(fsid, "npx vitest run")
    check("last run passed again: not blocked", stop(fsid, "All tests pass.") == "")

    out_sid = new_session()
    check("a claim outside a run (runs): not blocked", stop(out_sid, "All tests pass.") == "")
    check("a claim outside a run (always): blocked", blocked(stop(out_sid, "All tests pass.", scope="always")))


def write_findings(findings):
    with open(DIFF_OUT, "w") as f:
        json.dump({"base": "abc1234", "findings": findings}, f)


def test_weakened():
    sid = new_session()
    start_run(sid)
    bash_ok(sid, "true", stdout="af-worktree: READY path=%s/wt branch=feature/x base=abc (origin/main)" % TMP)
    write_findings([{"kind": "SKIPPED", "path": "src/a.test.ts", "line": 12, "text": "it.skip('x')", "delta": None}])
    reset_calls()
    out = stop(sid, "Finished the feature.")
    diff_calls = [c for c in calls() if c[0] == "af-test-diff"]
    check("weakened tests: Stop is blocked", blocked(out) and "a.test.ts" in out, out)
    check("af-test-diff ran on the newest working copy",
          diff_calls and diff_calls[0] == ["af-test-diff", "--json", TMP + "/wt"], str(diff_calls))
    check("weakened tests: not blocked a second time", stop(sid, "Finished the feature.") == "")

    sid2 = new_session()
    start_run(sid2)
    check("weakened tests already named in the report: not blocked",
          stop(sid2, "Skipped src/a.test.ts because the API is gone.") == "")
    sid3 = new_session()
    start_run(sid3)
    out = stop(sid3, "Finished.", event="SubagentStop", agent_id="a9", agent_type="autofeature:x")
    check("weakened check is not done on SubagentStop", out == "")
    write_findings([])
    sid4 = new_session()
    start_run(sid4)
    check("no findings: not blocked", stop(sid4, "Finished the feature.") == "")
    os.remove(DIFF_OUT)


def test_precompact():
    wt = os.path.join(TMP, "wt-pc")
    os.makedirs(os.path.join(wt, ".autofeature", "checkpoints"))
    older = os.path.join(wt, ".autofeature", "checkpoints", "20260101-000000-review.md")
    with open(older, "w") as f:
        f.write("# Review\n\n## Limits\n\n- fix attempts: 2 of 3\n\n## Other\n\nx\n")
    sid = new_session()
    start_run(sid)
    hook(ev(sid, "PostToolUse", tool_name="EnterWorktree", tool_input={}, tool_response={"worktreePath": wt}))
    hook(ev(sid, "PostToolUse", tool_name="Read", tool_input={"file_path": "/p/skills/autofeature/steps/07-implement.md"},
            tool_response={}))
    out = hook(ev(sid, "PreCompact", trigger="auto"))[1]
    folder = os.path.join(wt, ".autofeature", "checkpoints")
    made = [n for n in os.listdir(folder) if n.endswith("-before-summary.md")]
    text = open(os.path.join(folder, made[0])).read() if made else ""
    check("PreCompact in a run writes a checkpoint naming the step file",
          made and "steps/07-implement.md" in text
          and text.startswith("# Checkpoint written by the plugin before the conversation was summarised"), text[:200])
    check("the checkpoint copies the Limits block", "fix attempts: 2 of 3" in text and "## Other" not in text)
    check("PreCompact prints the keep-in-summary line", "07-implement.md" in out and wt in out, out)
    sid2 = new_session()
    start_run(sid2)
    hook(ev(sid2, "PostToolUse", tool_name="Bash", tool_input={"command": "git log -- /p/skills/award-map/steps/06-author.md"},
            tool_response={"stdout": ""}))
    check("a step file named in a command that does not read it is not counted",
          not state_of(sid2).get("last_step"), state_of(sid2).get("last_step"))
    hook(ev(sid2, "PostToolUse", tool_name="Bash",
            tool_input={"command": "cd /x || exit 1; cat -n /p/skills/award-map/steps/06-author.md | head"},
            tool_response={"stdout": "..."}))
    check("a step file read through the shell counts as read", state_of(sid2).get("last_step") == "/p/skills/award-map/steps/06-author.md",
          state_of(sid2).get("last_step"))

    sid2 = new_session()
    cwd = os.path.join(TMP, "plain")
    os.makedirs(cwd)
    out = hook(ev(sid2, "PreCompact", trigger="auto", cwd=cwd))[1]
    check("PreCompact outside a run writes nothing",
          out == "" and not os.path.exists(os.path.join(cwd, ".autofeature")))

    out = hook(ev(sid, "SessionStart", source="compact"))[1]
    check("SessionStart compact in a run prints the re-read line",
          "re-read" in out and "07-implement.md" in out and "before-summary.md" in out, out)
    out = hook(ev(sid, "SessionStart", source="startup"))[1]
    check("SessionStart startup prints nothing", out == "")
    out = hook(ev(sid2, "SessionStart", source="compact"))[1]
    check("SessionStart compact outside a run prints nothing", out == "")


def test_teardown():
    reset_calls()
    sid = new_session()
    stop(sid, "done", event="SubagentStop", agent_id="agent-7", agent_type="general-purpose")
    check("SubagentStop calls af-serve stop --agent <id>",
          ["af-serve", "stop", "--agent", "agent-7"] in calls(), str(calls()))
    reset_calls()
    stop(sid, "summary", event="SubagentStop", agent_id="agent-8", agent_type="")
    check("SubagentStop with empty agent_type calls nothing", calls() == [], str(calls()))
    reset_calls()
    stop(sid, "done", event="SubagentStop", agent_id="agent-9", agent_type="x", scope="off")
    check("SubagentStop teardown still runs with hooks off",
          ["af-serve", "stop", "--agent", "agent-9"] in calls())

    reset_calls()
    rc, out, took = hook(ev(sid, "SessionEnd", reason="exit"))
    check("SessionEnd calls af-serve stop --session <id> --fast",
          calls() == [["af-serve", "stop", "--session", sid, "--fast"]], str(calls()))
    check("SessionEnd returns in under 1.5 s", took < 1.5, "%.2f s" % took)

    reset_calls()
    old = os.path.join(STATE, "sessions", "old-session.json")
    with open(old, "w") as f:
        f.write("{}")
    os.utime(old, (time.time() - 15 * 86400,) * 2)
    fresh = os.path.join(STATE, "sessions", "fresh-session.json")
    with open(fresh, "w") as f:
        f.write("{}")
    hook(ev(sid, "SessionStart", source="startup"))
    check("SessionStart runs af-serve stop --dead", ["af-serve", "stop", "--dead"] in calls())
    check("SessionStart deletes session files older than 14 days", not os.path.exists(old))
    check("SessionStart keeps newer session files", os.path.exists(fresh))


def test_stamp_and_state():
    reset_calls()
    sid = new_session()
    bash_ok(sid, "af-serve start --name api -- node x",
            stdout="af-serve: STARTED api id=api-1a2b3c4d pid=5 port=3100 log=/x\naf-serve: READY api after 2s",
            agent_id="agent-3", agent_type="x")
    check("a STARTED line inside an agent is stamped",
          ["af-serve", "stamp", "--id", "api-1a2b3c4d", "--agent", "agent-3"] in calls(), str(calls()))
    reset_calls()
    bash_ok(sid, "af-serve start --name api -- node x",
            stdout="af-serve: STARTED api id=api-1a2b3c4d pid=5 port=3100 log=/x")
    check("a STARTED line in the main session is not stamped", calls() == [], str(calls()))
    hook(ev(sid, "PostToolUse", tool_name="Agent", tool_input={"model": "sonnet"}, tool_response={}))
    hook(ev(sid, "PostToolUse", tool_name="Agent", tool_input={"model": "sonnet"}, tool_response={}))
    st = state_of(sid)
    check("agents_started counts agents", st.get("agents_started") == 2, str(st.get("agents_started")))
    hook(ev(sid, "PostToolUse", tool_name="Read", tool_input={"file_path": "/r/src/a.md"}, tool_response={}))
    check("reading a file that is not a step file does not set last_step", state_of(sid).get("last_step") is None)


def test_concurrency():
    sid = new_session()
    env = base_env()
    procs = []
    for i in range(12):
        p = ev(sid, "PostToolUse", tool_name="Agent", tool_input={"model": "sonnet"}, tool_response={})
        pr = subprocess.Popen([HOOK], stdin=subprocess.PIPE, stdout=subprocess.DEVNULL,
                              stderr=subprocess.DEVNULL, env=env)
        pr.stdin.write(json.dumps(p).encode())
        pr.stdin.close()
        procs.append(pr)
    for pr in procs:
        pr.wait(timeout=30)
    n = state_of(sid).get("agents_started")
    check("12 hooks at once for one session lose no update", n == 12, "agents_started=%s" % n)


def test_bad_payload_and_speed():
    log = os.path.join(STATE, "hook-errors.log")
    before = open(log).read().count("\n") if os.path.exists(log) else 0
    rc, out, _ = hook(None, raw="this is not json")
    after = open(log).read() if os.path.exists(log) else ""
    check("a payload that is not JSON: exit 0, nothing printed", rc == 0 and out == "", "rc=%s out=%r" % (rc, out))
    check("a payload that is not JSON: one entry in hook-errors.log",
          after.count("Traceback") >= 1 and after[after.rfind("Traceback"):].count("Traceback") == 1
          and len(after.splitlines()) > before)
    before_text = after
    rc, out, _ = hook(ev(new_session(), "PreToolUse", tool_name="Bash", tool_input={"command": "ls"}))
    after = open(log).read() if os.path.exists(log) else ""
    check("a good payload writes nothing to hook-errors.log", rc == 0 and after == before_text)

    sid = new_session()
    t = time.time()
    for i in range(20):
        hook(ev(sid, "PreToolUse", tool_name="Bash", tool_input={"command": "ls %d" % i}))
    took = time.time() - t
    check("20 PreToolUse Bash calls outside a run take under 3 s", took < 3.0, "%.2f s" % took)


def main():
    setup()
    try:
        test_files()
        test_claim_matcher()
        test_spawn_guard()
        test_fable_words()
        test_shell_edits()
        test_ship_claims()
        test_run_ends()
        test_checkpoint_kept_out_of_git()
        test_fork()
        test_breaker()
        test_tests_pass()
        test_weakened()
        test_precompact()
        test_teardown()
        test_stamp_and_state()
        test_concurrency()
        test_bad_payload_and_speed()
    finally:
        shutil.rmtree(TMP, ignore_errors=True)
    print("%d failed" % len(FAILED) if FAILED else "all checks passed")
    sys.exit(1 if FAILED else 0)


if __name__ == "__main__":
    main()
