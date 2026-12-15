#!/usr/bin/env python3
"""serve.py: self-test for bin/af-serve. No network, no model, under a minute.

    python3 evals/checks/serve.py

Runs af-serve against tiny Python servers in a temp folder, with AF_STATE_DIR pointing into it
and `sleep` processes standing in for the Claude session that owns things. Every behaviour is
checked both ways: the thing that must happen, and the thing that must not. Prints one line per
check (`ok   <name>` or `FAIL <name>: why`) and exits 1 if any failed. Everything it starts is
stopped before it exits, and the last checks prove that.
"""
import fcntl
import glob
import json
import os
import shutil
import signal
import socket
import subprocess
import sys
import tempfile
import time

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
SERVE = os.path.join(ROOT, "bin", "af-serve")
USE_PROC = os.path.exists("/proc/self/stat")

FAILED = []
PIDS = set()        # every pid the test knows it caused, checked at the end
CHILDREN = []       # Popen objects the test itself started


def check(name, ok, why=""):
    if ok:
        print("ok   %s" % name, flush=True)
    else:
        print("FAIL %s: %s" % (name, why), flush=True)
        FAILED.append(name)


def free_port():
    with socket.socket() as s:
        s.bind(("127.0.0.1", 0))
        return s.getsockname()[1]


def answers(port):
    try:
        with socket.create_connection(("127.0.0.1", port), timeout=1):
            return True
    except OSError:
        return False


def alive(pid):
    try:
        os.kill(pid, 0)
    except ProcessLookupError:
        return False
    except PermissionError:
        return True
    if USE_PROC:
        try:
            with open("/proc/%d/stat" % pid) as f:
                return f.read().rsplit(")", 1)[1].split()[0] != "Z"
        except (OSError, IndexError):
            return False
    r = subprocess.run(["ps", "-o", "stat=", "-p", str(pid)], capture_output=True, text=True)
    return bool(r.stdout.strip()) and not r.stdout.strip().startswith("Z")


def wait_for(fn, secs, every=0.1):
    end = time.time() + secs
    while time.time() < end:
        if fn():
            return True
        time.sleep(every)
    return fn()


class Env:
    def __init__(self, tmp):
        self.tmp = tmp
        self.state = os.path.join(tmp, "state")
        self.work = os.path.join(tmp, "work")
        os.makedirs(self.work)

    def owner(self, session):
        """A fake Claude process: a sleep whose pid stands in for CLAUDE_PID."""
        p = subprocess.Popen(["sleep", "300"], stdin=subprocess.DEVNULL)
        CHILDREN.append(p)
        PIDS.add(p.pid)
        return {"CLAUDE_PID": str(p.pid), "CLAUDE_CODE_SESSION_ID": session, "_proc": p}

    def run(self, args, owner=None, timeout=60, extra=None):
        env = {k: v for k, v in os.environ.items()
               if k not in ("CLAUDE_PID", "CLAUDE_CODE_SESSION_ID", "CLAUDE_KEEP_ALIVE")}
        env["AF_STATE_DIR"] = self.state
        if owner:
            env.update({k: v for k, v in owner.items() if not k.startswith("_")})
        env.update(extra or {})
        t = time.time()
        r = subprocess.run([sys.executable, SERVE] + args, cwd=self.work, env=env, stdin=subprocess.DEVNULL,
                           stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True, timeout=timeout)
        r.took = time.time() - t
        for line in r.stdout.splitlines():
            if " pid=" in line and "STARTED" in line:
                PIDS.add(int(line.split(" pid=")[1].split()[0]))
        return r

    def entries(self, name=None):
        out = []
        for p in glob.glob(os.path.join(self.state, "started", "*.json")):
            try:
                with open(p) as f:
                    e = json.load(f)
            except (OSError, ValueError):
                continue
            if name is None or e.get("name") == name:
                out.append(e)
        return out

    def server(self, port):
        return ["python3", "-m", "http.server", str(port), "--bind", "127.0.0.1"]


def write_forker(tmp):
    path = os.path.join(tmp, "forker.py")
    with open(path, "w") as f:
        f.write(
            "import http.server, subprocess, sys\n"
            "child = subprocess.Popen([sys.executable, '-c', 'import time; time.sleep(300)'])\n"
            "open(sys.argv[2], 'w').write(str(child.pid))\n"
            "http.server.HTTPServer(('127.0.0.1', int(sys.argv[1])),\n"
            "                       http.server.SimpleHTTPRequestHandler).serve_forever()\n")
    return path


def main():
    tmp = tempfile.mkdtemp(prefix="af-serve-check-")
    t0 = time.time()
    env = Env(tmp)
    try:
        tests(env, tmp)
    finally:
        cleanup(env)
        shutil.rmtree(tmp, ignore_errors=True)
    print("%d failed, %.1f s" % (len(FAILED), time.time() - t0))
    sys.exit(1 if FAILED else 0)


def tests(env, tmp):
    A = env.owner("sess-A")
    B = env.owner("sess-B")

    # --- start with a port
    p1 = free_port()
    check("port is closed before start (control)", not answers(p1))
    r = env.run(["start", "--name", "web", "--port", str(p1), "--deadline", "20", "--"] + env.server(p1), A)
    check("start: READY and exit 0", r.returncode == 0 and "READY web" in r.stdout, r.stdout)
    check("start: STARTED line comes before READY",
          "STARTED web id=web-" in r.stdout and r.stdout.index("STARTED") < r.stdout.index("READY"), r.stdout)
    check("start: the port answers", answers(p1))
    ents = env.entries("web")
    check("start: one entry exists", len(ents) == 1, ents)
    web_pid = ents[0]["pid"] if ents else 0
    check("start: the process leads its own group, not the caller's",
          web_pid and os.getpgid(web_pid) == web_pid and os.getpgid(web_pid) != os.getpgid(0))
    check("start: the entry has a start marker and an owner",
          ents and ents[0]["proc_start"] and ents[0]["owner"]["session"] == "sess-A"
          and ents[0]["owner"]["claude_pid"] == int(A["CLAUDE_PID"]), ents)
    check("start: a watcher holds the owner's lock", watcher_running(env, A))

    # --- start again, same name
    r = env.run(["start", "--name", "web", "--port", str(p1), "--"] + env.server(p1), A)
    check("start again: REUSED", r.returncode == 0 and "REUSED web" in r.stdout, r.stdout)
    check("start again: not STARTED, still one entry, same pid",
          "STARTED" not in r.stdout and len(env.entries("web")) == 1
          and env.entries("web")[0]["pid"] == web_pid, r.stdout)

    # --- port taken by something this script did not start
    p2 = free_port()
    foreign = subprocess.Popen(env.server(p2), cwd=tmp, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    CHILDREN.append(foreign)
    PIDS.add(foreign.pid)
    wait_for(lambda: answers(p2), 10)
    r = env.run(["start", "--name", "foreign", "--port", str(p2), "--"] + env.server(p2), A)
    check("port taken and answering: REUSED, nothing recorded",
          r.returncode == 0 and "REUSED foreign port=%d (already answering" % p2 in r.stdout, r.stdout)
    check("port taken and answering: no entry written", env.entries("foreign") == [])
    r = env.run(["start", "--name", "foreign", "--port", str(p2), "--ready", "log:never-printed", "--"]
                + env.server(p2), A)
    check("port taken but not ready: PORT TAKEN, exit 3",
          r.returncode == 3 and "PORT TAKEN foreign" in r.stdout, r.stdout)
    check("port taken but not ready: no entry, foreign server untouched",
          env.entries("foreign") == [] and alive(foreign.pid))

    # --- never listens
    p3 = free_port()
    r = env.run(["start", "--name", "mute", "--port", str(p3), "--deadline", "3", "--",
                 "sh", "-c", "echo hello-from-the-log; exec sleep 300"], A)
    check("never listens: NOT READY at the deadline, exit 124",
          r.returncode == 124 and "NOT READY mute" in r.stdout and "deadline passed" in r.stdout, r.stdout)
    check("never listens: the log tail is printed", "hello-from-the-log" in r.stdout, r.stdout)
    mute_pid = pid_from(r.stdout)
    check("never listens: process gone, no entry left",
          mute_pid and not alive(mute_pid) and env.entries("mute") == [], r.stdout)

    # --- exits at once, and does not exist
    p4 = free_port()
    r = env.run(["start", "--name", "quick", "--port", str(p4), "--deadline", "20", "--", "sh", "-c", "exit 3"], A)
    check("exits at once: exit 1, process exited",
          r.returncode == 1 and "process exited" in r.stdout, r.stdout)
    check("exits at once: no entry left", env.entries("quick") == [])
    r = env.run(["start", "--name", "nosuch", "--", os.path.join(tmp, "no-such-program")], A)
    check("no such command: exit 121", r.returncode == 121 and "COULD NOT START" in r.stdout, r.stdout)
    check("no such command: no entry", env.entries("nosuch") == [])

    # --- stop by name, with a child in the group
    p5 = free_port()
    childfile = os.path.join(tmp, "child.pid")
    forker = write_forker(tmp)
    r = env.run(["start", "--name", "forky", "--port", str(p5), "--deadline", "20", "--",
                 "python3", forker, str(p5), childfile], A)
    check("forking server: READY", r.returncode == 0 and "READY forky" in r.stdout, r.stdout)
    wait_for(lambda: os.path.exists(childfile) and os.path.getsize(childfile) > 0, 5)
    try:
        child = int(open(childfile).read())
        PIDS.add(child)
    except (OSError, ValueError):
        child = 0
    forky_pid = pid_from(r.stdout)
    check("forking server: its child is alive before the stop (control)", child and alive(child))
    r = env.run(["stop", "forky"], B)
    check("stop by name from another session: nothing to stop",
          "nothing to stop" in r.stdout and alive(forky_pid), r.stdout)
    r = env.run(["stop", "forky"], A)
    check("stop by name: STOPPED", r.returncode == 0 and "STOPPED forky" in r.stdout, r.stdout)
    check("stop by name: leader and child both gone",
          wait_for(lambda: not alive(forky_pid) and not alive(child), 3))
    check("stop by name: port closed, entry removed", not answers(p5) and env.entries("forky") == [])
    r = env.run(["stop", "forky"], A)
    check("stop again: nothing to stop", r.returncode == 0 and "nothing to stop" in r.stdout, r.stdout)

    # --- --session and --agent
    s1, s2, s3 = free_port(), free_port(), free_port()
    env.run(["start", "--name", "sa", "--port", str(s1), "--"] + env.server(s1), A)
    rb = env.run(["start", "--name", "sb", "--port", str(s2), "--"] + env.server(s2), B)
    env.run(["start", "--name", "sc", "--port", str(s3), "--"] + env.server(s3), B)
    r = env.run(["stop", "--session", "sess-A"], B)
    check("--session A stops A's entries", "STOPPED sa" in r.stdout and not answers(s1), r.stdout)
    check("--session A leaves session B's entries", answers(s2) and answers(s3) and "sb" not in r.stdout, r.stdout)
    check("--session A also stopped A's other servers (web)", not answers(p1), r.stdout)
    sb_id = id_from(rb.stdout)
    r = env.run(["stamp", "--id", sb_id, "--agent", "agent-x"], B)
    check("stamp: silent, exit 0", r.returncode == 0 and r.stdout == "", r.stdout)
    r = env.run(["stamp", "--id", "unknown-00000000", "--agent", "agent-x"], B)
    check("stamp unknown id: exit 0", r.returncode == 0 and r.stdout == "", r.stdout)
    r = env.run(["stop", "--agent", "agent-x"], B)
    check("--agent stops the stamped entry", "STOPPED sb" in r.stdout and not answers(s2), r.stdout)
    check("--agent leaves the unstamped one", answers(s3) and len(env.entries("sc")) == 1, r.stdout)
    env.run(["stop", "sc"], B)

    # --- keep, and the owner killed outright
    C = env.owner("sess-C")
    k1, k2, k3 = free_port(), free_port(), free_port()
    env.run(["start", "--name", "kept", "--keep", "--port", str(k1), "--"] + env.server(k1), C)
    env.run(["start", "--name", "plain", "--port", str(k2), "--"] + env.server(k2), C)
    rb = env.run(["start", "--name", "bside", "--port", str(k3), "--"] + env.server(k3), B)
    check("three servers up for the owner test", answers(k1) and answers(k2) and answers(k3), rb.stdout)
    env.run(["stop", "--mine"], C)
    check("--keep survives --mine, plain one does not", answers(k1) and not answers(k2))
    env.run(["start", "--name", "plain", "--port", str(k2), "--"] + env.server(k2), C)
    env.run(["stop", "--session", "sess-C"], B)
    check("--keep survives --session, plain one does not", answers(k1) and not answers(k2))
    env.run(["start", "--name", "plain", "--port", str(k2), "--"] + env.server(k2), C)
    check("watcher running for owner C", watcher_running(env, C))
    os.kill(int(C["CLAUDE_PID"]), signal.SIGKILL)
    C["_proc"].wait()
    t = time.time()
    gone = wait_for(lambda: not answers(k2) and env.entries("plain") == [], 10)
    check("owner killed: watcher stopped its server within 10 s (%.1f s)" % (time.time() - t), gone)
    check("owner killed: another owner's server is still up", answers(k3))
    check("owner killed: the --keep server is still up", answers(k1))
    r = env.run(["list", "--json"], B)
    try:
        rows = {e["name"]: e for e in json.loads(r.stdout)}
    except ValueError:
        rows = {}
    check("list --json: dead owner shows owner_alive false",
          rows.get("kept", {}).get("owner_alive") is False, r.stdout)
    check("list --json: live owner shows owner_alive true and alive true",
          rows.get("bside", {}).get("owner_alive") is True and rows.get("bside", {}).get("alive") is True, r.stdout)
    r = env.run(["list"], B)
    check("list: OWNER GONE and keep shown", "OWNER GONE" in r.stdout and " keep " in r.stdout, r.stdout)
    r = env.run(["stop", "--dead"], B)
    check("--keep survives --dead", answers(k1) and "kept" not in r.stdout, r.stdout)
    r = env.run(["stop", "kept", "--any"], B)
    check("--keep is stopped by name", "STOPPED kept" in r.stdout and not answers(k1), r.stdout)
    env.run(["stop", "bside"], B)

    # --- a stale entry whose pid now belongs to another process
    # Its own group leader, like a real server, so a wrong group signal would really land.
    victim = subprocess.Popen(["sleep", "300"], stdin=subprocess.DEVNULL, start_new_session=True)
    CHILDREN.append(victim)
    PIDS.add(victim.pid)
    os.makedirs(os.path.join(env.state, "started"), exist_ok=True)
    stale = {"id": "stale-0badf00d", "name": "stale", "kind": "process", "pid": victim.pid,
             "pgid": victim.pid, "proc_start": "not-the-real-marker", "started": time.time() - 3600,
             "port": None, "log": None, "cwd": tmp, "cmd": "sleep", "stop_cmd": None, "keep": False,
             "owner": {"claude_pid": int(B["CLAUDE_PID"]), "claude_start": None,
                       "session": "sess-B", "agent": None}}
    with open(os.path.join(env.state, "started", "stale-0badf00d.json"), "w") as f:
        json.dump(stale, f)
    r = env.run(["stop", "stale"], B)
    check("reused pid: ALREADY GONE and the entry is dropped",
          "ALREADY GONE stale" in r.stdout and env.entries("stale") == [], r.stdout)
    time.sleep(0.3)
    check("reused pid: the other process was not signalled", alive(victim.pid) and victim.poll() is None)

    # --- add, stop, forget
    mark1, mark2 = os.path.join(tmp, "stopped-1"), os.path.join(tmp, "stopped-2")
    r = env.run(["add", "--name", "sim", "--stop", "touch %s" % mark1], B)
    check("add: RECORDED", "RECORDED sim id=sim-" in r.stdout and len(env.entries("sim")) == 1, r.stdout)
    check("add: stop command not run yet (control)", not os.path.exists(mark1))
    r = env.run(["stop", "sim"], B)
    check("add then stop: the stop command ran", os.path.exists(mark1) and "STOPPED sim" in r.stdout, r.stdout)
    env.run(["add", "--name", "sim2", "--stop", "touch %s" % mark2], B)
    r = env.run(["forget", "sim2"], B)
    check("forget: entry removed", r.returncode == 0 and env.entries("sim2") == [], r.stdout)
    check("forget: the stop command did not run", not os.path.exists(mark2))
    r = env.run(["forget", "sim2"], B)
    check("forget an unknown name: exit 0", r.returncode == 0)

    # --- --fast
    f1 = free_port()
    env.run(["start", "--name", "fasty", "--port", str(f1), "--"] + env.server(f1), B)
    check("fast: server up before (control)", answers(f1))
    r = env.run(["stop", "--session", "sess-B", "--fast"], B)
    check("fast: returns in under 1 s (%.2f s)" % r.took, r.took < 1.0, r.stdout)
    check("fast: server gone within 15 s",
          wait_for(lambda: not answers(f1) and env.entries("fasty") == [], 15), r.stdout)

    # --- the end
    for o in (A, B):
        os.kill(int(o["CLAUDE_PID"]), signal.SIGKILL)
        o["_proc"].wait()
    victim.kill()
    victim.wait()
    foreign.kill()
    foreign.wait()
    check("end: no entries left", wait_for(lambda: env.entries() == [], 5), env.entries())
    check("end: every watcher has exited", wait_for(lambda: not any_watcher(env), 8))
    left = [p for p in PIDS if alive(p)]
    check("end: no process started by the test is alive", not left, left)


def pid_from(out):
    for line in out.splitlines():
        if "STARTED" in line and " pid=" in line:
            return int(line.split(" pid=")[1].split()[0])
    return 0


def id_from(out):
    for line in out.splitlines():
        if " id=" in line:
            return line.split(" id=")[1].split()[0]
    return ""


def lock_held(path):
    fd = os.open(path, os.O_RDWR)
    try:
        fcntl.flock(fd, fcntl.LOCK_EX | fcntl.LOCK_NB)
        return False
    except OSError:
        return True
    finally:
        os.close(fd)


def watcher_running(env, owner):
    path = os.path.join(env.state, "started", ".watch-%s.lock" % owner["CLAUDE_PID"])
    return wait_for(lambda: os.path.exists(path) and lock_held(path), 3)


def any_watcher(env):
    for path in glob.glob(os.path.join(env.state, "started", ".watch-*.lock")):
        if lock_held(path):
            return True
        try:
            pid = int(open(path).read().strip() or 0)
        except (OSError, ValueError):
            pid = 0
        if pid and alive(pid):
            return True
    return False


def cleanup(env):
    """Whatever happened above, leave nothing running."""
    for e in env.entries():
        pid = e.get("pid")
        if pid and pid in PIDS:
            try:
                os.killpg(pid, signal.SIGKILL)
            except OSError:
                pass
    for path in glob.glob(os.path.join(env.state, "started", ".watch-*.lock")):
        try:
            pid = int(open(path).read().strip() or 0)
            if pid and alive(pid) and lock_held(path):
                os.kill(pid, signal.SIGKILL)
        except (OSError, ValueError):
            pass
    for p in CHILDREN:
        if p.poll() is None:
            p.kill()
            p.wait()


if __name__ == "__main__":
    main()
