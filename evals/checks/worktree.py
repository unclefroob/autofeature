#!/usr/bin/env python3
"""Self-test for bin/af-worktree. No network, no model.

Every repo here is a throwaway made in a temp folder, with a local bare repo as its origin. The
script under test is only ever pointed at those (always with --repo, or from inside one). Prints
one line per check (`ok   <name>` or `FAIL <name>: why`) and exits 1 if any failed.
"""
import hashlib
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
import time

HERE = os.path.dirname(os.path.realpath(__file__))
SCRIPT = os.path.join(os.path.dirname(os.path.dirname(HERE)), "bin", "af-worktree")
TMP = os.path.realpath(tempfile.mkdtemp(prefix="af-worktree-test-"))

ENV = {k: v for k, v in os.environ.items() if not k.startswith("GIT_")}
ENV.update(HOME=TMP, GIT_CONFIG_GLOBAL="/dev/null", GIT_CONFIG_NOSYSTEM="1", GIT_TERMINAL_PROMPT="0",
           AF_STATE_DIR=os.path.join(TMP, "state"))
IDENT = ("-c", "user.name=t", "-c", "user.email=t@t", "-c", "commit.gpgsign=false")

results = []


def check(name, ok, why=""):
    results.append(bool(ok))
    print(("ok   %s" % name) if ok else ("FAIL %s: %s" % (name, why)))


def g(cwd, *args):
    r = subprocess.run(("git", "-C", cwd) + IDENT + args, capture_output=True, text=True, env=ENV)
    if r.returncode != 0:
        raise RuntimeError("git %s failed: %s" % (" ".join(args), r.stderr))
    return r.stdout.strip()


def af(repo, *args, cwd=None):
    """Run af-worktree against a throwaway repo. Never against anything outside TMP."""
    assert os.path.realpath(repo).startswith(TMP + os.sep), repo
    r = subprocess.run([sys.executable, SCRIPT] + list(args) + ["--repo", repo],
                       capture_output=True, text=True, env=ENV, cwd=cwd or TMP, timeout=120)
    return r.returncode, r.stdout, r.stderr


def put(path, text="x\n"):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, "w") as f:
        f.write(text)


def make_repo(case, origin=True):
    """TMP/<case>/repo with one commit on main, ignored build folders and env files, and an origin."""
    root = os.path.join(TMP, case)
    repo = os.path.join(root, "repo")
    os.makedirs(repo)
    g(repo, "init", "-q")
    g(repo, "symbolic-ref", "HEAD", "refs/heads/main")
    put(os.path.join(repo, ".gitignore"), "node_modules/\n.env\n.env.*\n.envrc\ndata/raw/\n")
    for f in ("README.md", "package.json", "src/a.txt", "web/package.json", "docs/readme.md",
              "a/b/c/package.json", ".env.example"):
        put(os.path.join(repo, f), "tracked %s\n" % f)
    g(repo, "add", "-A")
    g(repo, "add", "-f", ".env.example")
    g(repo, "commit", "-q", "-m", "first")
    for f in ("node_modules/x/index.js", "web/node_modules/y.js", "docs/node_modules/z.js",
              "a/b/c/node_modules/w.js", ".env", ".envrc", "web/.env.local", "data/raw/big.csv"):
        put(os.path.join(repo, f), "untracked %s\n" % f)
    if origin:
        bare = os.path.join(root, "origin.git")
        g(root, "init", "-q", "--bare", bare)
        g(bare, "symbolic-ref", "HEAD", "refs/heads/main")
        g(repo, "remote", "add", "origin", bare)
        g(repo, "push", "-q", "-u", "origin", "main")
    return repo


def ready_path(out):
    m = re.search(r"READY path=(\S+)", out)
    return m.group(1) if m else None


def snapshot(repo):
    """Branch, HEAD, index, status and every file's bytes (including untracked) for a repo."""
    h = hashlib.sha1()
    for here, dirs, names in os.walk(repo):
        dirs[:] = sorted(d for d in dirs if d != ".git")
        for n in sorted(names):
            p = os.path.join(here, n)
            h.update(p.encode())
            h.update(os.readlink(p).encode() if os.path.islink(p) else open(p, "rb").read())
    return (g(repo, "symbolic-ref", "HEAD"), g(repo, "rev-parse", "HEAD"), g(repo, "ls-files", "-s"),
            g(repo, "status", "--porcelain", "-uall"), h.hexdigest())


def status(path):
    return g(path, "status", "--short")


def exclude_lines(repo):
    with open(os.path.join(repo, ".git", "info", "exclude")) as f:
        return [x for x in f.read().splitlines() if x.strip() and not x.startswith("#")]


# --- new: where it goes, what it starts from, what it leaves alone ----------------------------

def test_basic():
    repo = make_repo("basic")
    root = os.path.dirname(repo)
    # The user is on their own branch, with a commit that origin does not have.
    g(repo, "checkout", "-q", "-b", "work")
    put(os.path.join(repo, "src", "mine.txt"), "mine\n")
    g(repo, "add", "-A")
    g(repo, "commit", "-q", "-m", "mine")
    # Someone else moves origin/main on, after the repo last looked.
    other = os.path.join(root, "other")
    g(root, "clone", "-q", os.path.join(root, "origin.git"), other)
    put(os.path.join(other, "new.txt"), "new\n")
    g(other, "add", "-A")
    g(other, "commit", "-q", "-m", "second")
    g(other, "push", "-q", "origin", "main")
    origin_main = g(os.path.join(root, "origin.git"), "rev-parse", "main")

    before = snapshot(repo)
    rc, out, _ = af(repo, "new", "basic-slug")
    path = ready_path(out)
    check("new: exits 0 and prints READY", rc == 0 and path, "rc=%s out=%s" % (rc, out))
    path = path or ""
    check("new: working copy sits beside the repo, under .claude-work",
          path == os.path.join(root, ".claude-work", "repo-basic-slug"), path)
    check("new: working copy is not inside the repo", not path.startswith(repo + os.sep), path)
    check("new: branch feature/<slug> points at the fetched origin/main",
          g(repo, "rev-parse", "feature/basic-slug") == origin_main)
    check("new: branch does not point at the user's own HEAD",
          g(repo, "rev-parse", "feature/basic-slug") != g(repo, "rev-parse", "work"))
    check("new: READY line names the base sha", ("base=" + origin_main) in out, out)
    check("new: repo's branch, HEAD, index, status and file contents are unchanged", snapshot(repo) == before)
    put(os.path.join(repo, "src", "a.txt"), "changed\n")
    check("control: the snapshot does notice a change to the repo", snapshot(repo) != before)
    check("new: with a reachable origin it does not say it fell back",
          "no origin" not in out and "could not fetch" not in out, out)
    check("new: --no-track, the branch has no upstream",
          subprocess.run(["git", "-C", repo, "config", "branch.feature/basic-slug.remote"],
                         capture_output=True, env=ENV).returncode != 0)
    rc, out, _ = af(repo, "new", "Bad_Slug")
    check("new: a bad slug is refused with exit 2", rc == 2 and "BAD SLUG" in out, "rc=%s %s" % (rc, out))
    check("new: a bad slug creates nothing", not os.path.exists(os.path.join(root, ".claude-work", "repo-Bad_Slug")))


def test_uncommitted():
    repo = make_repo("dirty")
    wt = os.path.join(os.path.dirname(repo), ".claude-work", "repo-s1")
    put(os.path.join(repo, "src", "a.txt"), "edited in the repo\n")
    rc, out, _ = af(repo, "new", "s1")
    check("uncommitted: tracked change is refused, exit 3", rc == 3 and "UNCOMMITTED WORK" in out, "rc=%s %s" % (rc, out))
    check("uncommitted: the refusal lists the file and the way out",
          "src/a.txt" in out and "--leave-uncommitted" in out, out)
    check("uncommitted: the refusal creates no working copy and no branch",
          not os.path.exists(wt) and subprocess.run(["git", "-C", repo, "rev-parse", "--verify", "--quiet", "feature/s1"],
                                                    capture_output=True, env=ENV).returncode != 0)
    rc, out, _ = af(repo, "new", "s1", "--leave-uncommitted")
    check("uncommitted: --leave-uncommitted builds anyway", rc == 0 and os.path.isdir(wt), "rc=%s %s" % (rc, out))
    check("uncommitted: the change is still in the repo",
          open(os.path.join(repo, "src", "a.txt")).read() == "edited in the repo\n")
    check("uncommitted: the change is not in the working copy",
          open(os.path.join(wt, "src", "a.txt")).read() == "tracked src/a.txt\n")

    repo = make_repo("dirty2")
    put(os.path.join(repo, "stray.txt"), "untracked\n")
    rc, out, _ = af(repo, "new", "s2")
    check("uncommitted: an untracked file outside .autofeature is refused", rc == 3, "rc=%s %s" % (rc, out))

    repo = make_repo("dirty3")
    put(os.path.join(repo, ".autofeature", "designs", "brief.md"), "brief\n")
    put(os.path.join(repo, ".autofeature", "checkpoints", "c.md"), "cp\n")
    rc, out, _ = af(repo, "new", "s3")
    check("uncommitted: untracked files only under .autofeature are not a refusal", rc == 0, "rc=%s %s" % (rc, out))


# --- links -----------------------------------------------------------------------------------

def test_links():
    repo = make_repo("links")
    rc, out, _ = af(repo, "new", "l1")
    wt = ready_path(out) or ""
    top = os.path.join(wt, "node_modules")
    check("links: node_modules is a symlink to the repo's folder",
          os.path.islink(top) and os.readlink(top) == os.path.join(repo, "node_modules"), out)
    check("links: LINKED is printed for it", "LINKED node_modules" in out, out)
    check("links: git status in the working copy shows nothing", status(wt) == "", status(wt))
    g(wt, "add", "-A")
    check("links: git add -A stages nothing (the link is not picked up)", g(wt, "diff", "--cached", "--name-only") == "",
          g(wt, "diff", "--cached", "--name-only"))
    check("links: the exclude line is the exact path with no trailing slash",
          "/node_modules" in exclude_lines(repo) and "/web/node_modules" in exclude_lines(repo)
          and not any(x.rstrip().endswith("node_modules/") for x in exclude_lines(repo)),
          str(exclude_lines(repo)))
    check("the run's checkpoints and coordination file are kept out of git",
          {"/.autofeature/checkpoints/", "/.autofeature/coordination.md"} <= set(exclude_lines(repo)), str(exclude_lines(repo)))
    check("links: web/node_modules (tracked package.json, one level down) is linked",
          os.path.islink(os.path.join(wt, "web", "node_modules")))
    check("links: docs/node_modules (no package.json there) is not linked",
          not os.path.lexists(os.path.join(wt, "docs", "node_modules")))
    check("links: a/b/c/node_modules (three levels down) is not linked",
          not os.path.lexists(os.path.join(wt, "a", "b", "c", "node_modules")))

    # Control: the slash form really does get staged, so the check above can tell.
    repo2 = make_repo("links-control")
    wt2 = os.path.join(os.path.dirname(repo2), "by-hand")
    g(repo2, "worktree", "add", "-q", "--no-track", "-b", "by-hand", wt2, "main")
    os.symlink(os.path.join(repo2, "node_modules"), os.path.join(wt2, "node_modules"))
    with open(os.path.join(repo2, ".git", "info", "exclude"), "a") as f:
        f.write("node_modules/\n")
    g(wt2, "add", "-A")
    check("control: with a trailing-slash exclude line, git add -A DOES stage the node_modules link",
          "node_modules" in g(wt2, "diff", "--cached", "--name-only").splitlines(),
          g(wt2, "diff", "--cached", "--name-only"))

    # env files
    check("env: an ignored .env is linked", os.path.islink(os.path.join(wt, ".env")))
    check("env: an ignored .env.local in web/ is linked", os.path.islink(os.path.join(wt, "web", ".env.local")))
    check("env: the tracked .env.example is not linked",
          os.path.isfile(os.path.join(wt, ".env.example")) and not os.path.islink(os.path.join(wt, ".env.example")))
    check("env: .envrc (not .env or .env.*) is not linked", not os.path.lexists(os.path.join(wt, ".envrc")))
    check("env: .env that git already ignores by name gets no exclude line of its own",
          "/.env" not in exclude_lines(repo), str(exclude_lines(repo)))

    # --link
    repo3 = make_repo("links-extra")
    rc, out, _ = af(repo3, "new", "l3", "--link", "data/raw", "--link", "missing/thing", "--link", "README.md",
                    "--link", "../escape")
    wt3 = ready_path(out) or ""
    check("--link: data/raw (untracked folder) becomes a link",
          os.path.islink(os.path.join(wt3, "data", "raw")) and "LINKED data/raw" in out, out)
    g(wt3, "add", "-A")
    check("--link: git does not see it (status clean, nothing staged)",
          status(wt3) == "" and g(wt3, "diff", "--cached", "--name-only") == "", status(wt3))
    check("--link: a path that is not in the repo is not linked and no dangling link is left",
          not os.path.lexists(os.path.join(wt3, "missing", "thing")) and "NOT LINKED missing/thing" in out, out)
    check("--link: a tracked file is not replaced by a link",
          not os.path.islink(os.path.join(wt3, "README.md")) and "NOT LINKED README.md" in out, out)
    check("--link: a path that climbs out of the repo is refused", "NOT LINKED ../escape" in out, out)
    check("--link: the exclude line for data/raw has no trailing slash", "/data/raw" in exclude_lines(repo3),
          str(exclude_lines(repo3)))


# --- the run's papers ------------------------------------------------------------------------

def test_papers():
    repo = make_repo("papers")
    put(os.path.join(repo, ".autofeature", "designs", "brief.md"), "the brief\n")
    put(os.path.join(repo, ".autofeature", "coordination.md"), "coord\n")
    put(os.path.join(repo, ".autofeature", "logs", "run.log"), "noise\n")
    put(os.path.join(repo, ".autofeature", "notes.md"), "not a run paper\n")
    rc, out, _ = af(repo, "new", "p1")
    wt = ready_path(out) or ""
    check("papers: a brief under designs/ is copied in",
          open(os.path.join(wt, ".autofeature", "designs", "brief.md")).read() == "the brief\n" if wt else False, out)
    check("papers: coordination.md is copied in", os.path.isfile(os.path.join(wt, ".autofeature", "coordination.md")))
    check("papers: logs are not copied", not os.path.exists(os.path.join(wt, ".autofeature", "logs")))
    check("papers: other .autofeature files are not copied", not os.path.exists(os.path.join(wt, ".autofeature", "notes.md")))
    check("papers: the count is printed", "COPIED 2 run files" in out, out)


# --- reuse, path, list -----------------------------------------------------------------------

def test_reuse_list():
    repo = make_repo("reuse")
    rc, out, _ = af(repo, "list")
    check("list: with no working copies it says none", rc == 0 and "af-worktree: none" in out, out)
    rc, out, _ = af(repo, "path", "r1")
    check("path: with no working copy it prints nothing and exits 1", rc == 1 and out == "", "rc=%s %r" % (rc, out))
    rc, out, _ = af(repo, "new", "r1")
    first = ready_path(out)
    rc, out, _ = af(repo, "new", "r1")
    check("reuse: a second new says REUSED with the same path, exit 0",
          rc == 0 and ("REUSED path=%s" % first) in out, "rc=%s %s" % (rc, out))
    check("reuse: a second new makes no second working copy",
          len(os.listdir(os.path.join(os.path.dirname(repo), ".claude-work"))) == 1)
    check("reuse: the first new did not say REUSED", first is not None)
    rc, out, _ = af(repo, "path", "r1")
    check("path: prints the folder and nothing else", rc == 0 and out.strip() == first and out.count("\n") == 1, out)
    rc, out, _ = af(repo, "list")
    check("list: shows the slug with 0 ahead", "r1 " in out and "ahead=0" in out and "uncommitted=0" in out, out)
    rc, out, _ = af(repo, "list", "--json")
    rows = json.loads(out)
    check("list --json: one entry, 0 ahead, right branch",
          len(rows) == 1 and rows[0]["ahead"] == 0 and rows[0]["branch"] == "feature/r1" and rows[0]["slug"] == "r1", out)
    put(os.path.join(first, "src", "b.txt"), "b\n")
    g(first, "add", "-A")
    g(first, "commit", "-q", "-m", "work")
    put(os.path.join(first, ".autofeature", "checkpoints", "20250101-before.md"), "cp\n")
    put(os.path.join(first, "loose.txt"), "loose\n")
    rows = json.loads(af(repo, "list", "--json")[1])
    check("list: a commit in the working copy shows as 1 ahead", rows[0]["ahead"] == 1, str(rows))
    check("list: an uncommitted file is counted, the checkpoint is not",
          rows[0]["uncommitted"] == 1, str(rows))
    check("list: names the newest checkpoint file", rows[0]["checkpoint"] == "20250101-before.md", str(rows))
    # run from inside the working copy
    rc, out, _ = af(first, "list")
    check("inside: --repo pointing at the working copy lists the same one", rc == 0 and "r1 " in out and "ahead=1" in out, out)
    rc, out, _ = af(first, "new", "r2")
    p2 = ready_path(out) or ""
    check("inside: new from inside a working copy still lands beside the main repo",
          p2 == os.path.join(os.path.dirname(repo), ".claude-work", "repo-r2"), out)
    rc, out, _ = af(first, "list", "--json")
    check("inside: and the list then shows both", len(json.loads(out)) == 2, out)
    # default --repo is the current folder
    r = subprocess.run([sys.executable, SCRIPT, "path", "r2"], capture_output=True, text=True, env=ENV, cwd=first)
    check("inside: with no --repo, the current folder is used", r.stdout.strip() == p2, r.stdout + r.stderr)


def test_origin():
    repo = make_repo("noorigin", origin=False)
    rc, out, _ = af(repo, "new", "o1")
    check("origin missing: still works, from the local branch",
          rc == 0 and ready_path(out) and "(main)" in out, "rc=%s %s" % (rc, out))
    check("origin missing: says so", "no origin" in out, out)
    check("origin missing: the branch is at the local main",
          g(repo, "rev-parse", "feature/o1") == g(repo, "rev-parse", "main"))

    repo = make_repo("badorigin")
    g(repo, "remote", "set-url", "origin", os.path.join(TMP, "badorigin", "gone.git"))
    rc, out, _ = af(repo, "new", "o2")
    check("origin unreachable: still works and says it could not fetch",
          rc == 0 and ready_path(out) and "could not fetch" in out, "rc=%s %s" % (rc, out))
    check("origin unreachable: no claim that there is no origin", "no origin for" not in out, out)


def test_existing_branch():
    repo = make_repo("branchy")
    tree = g(repo, "rev-parse", "main^{tree}")
    ahead = g(repo, "commit-tree", tree, "-p", "main", "-m", "already here")
    g(repo, "branch", "feature/old", ahead)
    rc, out, _ = af(repo, "new", "old")
    wt = ready_path(out) or ""
    check("existing branch: used as it is", rc == 0 and wt and g(wt, "rev-parse", "HEAD") == ahead, "rc=%s %s" % (rc, out))
    check("existing branch: says how far ahead of the base it is", "1 commit ahead of origin/main" in out, out)
    rc, out, _ = af(make_repo("branchy2"), "new", "fresh")
    check("new branch: no 'already existed' line", "already existed" not in out, out)


# --- remove ----------------------------------------------------------------------------------

def test_from():
    repo = make_repo("from")
    g(repo, "checkout", "-q", "-b", "award/x")
    put(os.path.join(repo, "src", "unpushed.txt"), "not on origin\n")
    g(repo, "add", "-A")
    g(repo, "commit", "-q", "-m", "unpushed")
    head = g(repo, "rev-parse", "HEAD")
    rc, out, _ = af(repo, "new", "f1", "--from", "HEAD", "--branch", "award/x-part1")
    path = ready_path(out)
    check("from: starts at exactly the commit given, with the unpushed work",
          rc == 0 and path and g(path, "rev-parse", "HEAD") == head and os.path.exists(os.path.join(path, "src", "unpushed.txt")),
          "rc=%s %s" % (rc, out))
    check("from: node_modules and .env are linked there too",
          path and os.path.islink(os.path.join(path, "node_modules")) and os.path.islink(os.path.join(path, ".env")), out)
    rc, out, _ = af(repo, "new", "f2", "--from", "no-such-ref")
    check("from: a commit that does not exist is refused", rc == 1 and "NO SUCH COMMIT" in out, "rc=%s %s" % (rc, out))
    rc, out, _ = af(repo, "new", "f3", "--from", "HEAD", "--base", "main")
    check("from: not together with --base", rc == 2, "rc=%s %s" % (rc, out))


def test_remove():
    repo = make_repo("remove")
    put(os.path.join(repo, ".autofeature", "checkpoints", "old.md"), "repo copy, newer\n")
    rc, out, _ = af(repo, "new", "x1")
    wt = ready_path(out) or ""
    put(os.path.join(wt, ".autofeature", "checkpoints", "20250202-mid.md"), "written in the working copy\n")
    put(os.path.join(wt, ".autofeature", "tests", "plan.md"), "plan\n")
    old = os.path.join(wt, ".autofeature", "checkpoints", "old.md")
    put(old, "working copy, older\n")
    os.utime(old, (time.time() - 5000, time.time() - 5000))
    rc, out, _ = af(repo, "remove", "x1")
    check("remove clean: exit 0 and REMOVED, naming the kept branch",
          rc == 0 and "REMOVED %s (branch feature/x1 kept)" % wt in out, "rc=%s %s" % (rc, out))
    check("remove clean: the working copy is gone", not os.path.exists(wt))
    check("remove clean: the branch is kept",
          subprocess.run(["git", "-C", repo, "rev-parse", "--verify", "--quiet", "feature/x1"],
                         capture_output=True, env=ENV).returncode == 0)
    check("remove clean: a checkpoint written in the working copy is back in the repo",
          open(os.path.join(repo, ".autofeature", "checkpoints", "20250202-mid.md")).read() == "written in the working copy\n")
    check("remove clean: the tests folder paper is back too", os.path.isfile(os.path.join(repo, ".autofeature", "tests", "plan.md")))
    check("remove clean: an older copy does not overwrite a newer one in the repo",
          open(os.path.join(repo, ".autofeature", "checkpoints", "old.md")).read() == "repo copy, newer\n")
    check("remove clean: what the links pointed at is untouched",
          os.path.isfile(os.path.join(repo, "node_modules", "x", "index.js"))
          and os.path.isfile(os.path.join(repo, ".env")) and os.path.isfile(os.path.join(repo, "web", "node_modules", "y.js")))
    check("remove clean: the repo's own status is still clean",
          g(repo, "status", "--short") == "" or all(l.startswith("??") and ".autofeature" in l for l in g(repo, "status", "--short").splitlines()),
          g(repo, "status", "--short"))
    rc, out, _ = af(repo, "list")
    check("remove clean: list says none afterwards", "af-worktree: none" in out, out)
    rc, out, _ = af(repo, "remove", "x1")
    check("remove: a slug with no working copy exits 1", rc == 1 and "NO WORKING COPY" in out, "rc=%s %s" % (rc, out))

    # uncommitted change: not removed, nothing forced
    repo = make_repo("remove-dirty")
    rc, out, _ = af(repo, "new", "d1")
    wt = ready_path(out) or ""
    put(os.path.join(wt, "src", "a.txt"), "uncommitted edit\n")
    rc, out, _ = af(repo, "remove", "d1")
    check("remove dirty: exit 1 and NOT REMOVED with a reason", rc == 1 and "NOT REMOVED %s" % wt in out and len(out.split("(", 1)) == 2, "rc=%s %s" % (rc, out))
    check("remove dirty: the working copy is still there, edit intact",
          open(os.path.join(wt, "src", "a.txt")).read() == "uncommitted edit\n")
    check("remove dirty: the links are put back",
          os.path.islink(os.path.join(wt, "node_modules")) and os.path.islink(os.path.join(wt, ".env")))
    check("remove dirty: nothing says REMOVED", "REMOVED" not in out.replace("NOT REMOVED", ""), out)
    os.remove(os.path.join(wt, "src", "a.txt"))
    g(wt, "checkout", "--", "src/a.txt")
    put(os.path.join(wt, "brand-new.txt"), "untracked\n")
    rc, out, _ = af(repo, "remove", "d1")
    check("remove dirty: a new untracked file also stops it", rc == 1 and os.path.isdir(wt), "rc=%s %s" % (rc, out))
    os.remove(os.path.join(wt, "brand-new.txt"))
    rc, out, _ = af(repo, "remove", "d1")
    check("remove dirty: once the work is dealt with, it goes", rc == 0 and not os.path.exists(wt), "rc=%s %s" % (rc, out))


def main():
    try:
        for t in (test_basic, test_uncommitted, test_links, test_papers, test_reuse_list, test_origin,
                  test_existing_branch, test_from, test_remove):
            try:
                t()
            except Exception as e:  # a crashed test is a failed test, not a silent pass
                check(t.__name__, False, "crashed: %r" % e)
    finally:
        shutil.rmtree(TMP, ignore_errors=True)
    failed = results.count(False)
    print("%d checks, %d failed" % (len(results), failed))
    return 1 if failed else 0


if __name__ == "__main__":
    sys.exit(main())
