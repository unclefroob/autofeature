#!/usr/bin/env python3
"""project.py: self-test for what a run knows before it starts.

    python3 evals/checks/project.py

Covers bin/af-detect with a project file and an owner file, bin/af-context's owner and lessons
blocks, and bin/af-signins with stand-in tools. Temporary folders only, no network, no model.
Prints `ok   <name>` or `FAIL <name>: why` per check and exits 1 if any failed.
"""
import json
import os
import shutil
import subprocess
import sys
import tempfile
import time

BIN = os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "bin"))
TMP = os.path.realpath(tempfile.mkdtemp(prefix="af-project-test-"))
OWNER = os.path.join(TMP, "owner.md")
FAILED, COUNT = [], [0]


def check(name, ok, why=""):
    COUNT[0] += 1
    if not ok:
        FAILED.append(name)
    print("ok   %s" % name if ok else "FAIL %s: %s" % (name, why or "expectation not met"))


def put(path, text="x\n"):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, "w") as f:
        f.write(text)


def git(d, *a):
    subprocess.run(("git", "-C", d, "-c", "user.name=t", "-c", "user.email=t@example.com") + a,
                   check=True, capture_output=True)


def repo(*parts, **files):
    d = os.path.join(TMP, *parts)
    os.makedirs(d)
    git(d, "init", "-q", "-b", "main")
    for name, text in files.items():
        put(os.path.join(d, name.replace("__", "/").replace("_DOT_", ".")), text)
    git(d, "add", "-A")
    git(d, "commit", "-q", "--allow-empty", "-m", "start")
    return d


def run(tool, *args, cwd=TMP, **env):
    e = {k: v for k, v in os.environ.items() if not k.lower().startswith("claude_plugin_option_")}
    e.update(AF_OWNER_FILE=OWNER, AF_STATE_DIR=os.path.join(TMP, "state"), **env)
    r = subprocess.run([sys.executable, os.path.join(BIN, tool)] + list(args), cwd=cwd, env=e,
                       capture_output=True, text=True, timeout=60)
    return r.returncode, r.stdout


def info(d, **env):
    return json.loads(run("af-detect", d, "--json", **env)[1])


PROJECT = """# Project file

product: shop
siblings: storefront, billing-thing, gone-away
ios-scheme: My Shop
ios-device: iPhone 17 Pro
pr-base: develop
dev-url: <not set yet>

## Release
deploy: make deploy ENV=dev
signins: gh, az

## Lessons
- 2026-01-02 port: 3001 is taken by the proxy
"""


def test_detect():
    d = repo("a", "shop-ios", project_DOT_yml="name: x\n", _DOT_autofeature__project_DOT_md=PROJECT)
    repo("a", "storefront", package_DOT_json='{"dependencies": {"react": "1"}}')
    repo("a", "shop-api", package_DOT_json='{"dependencies": {"express": "1"}}')
    far = repo("elsewhere", "billing-thing", package_DOT_json='{"dependencies": {"express": "1"}}')
    put(OWNER, "# Owner\n\nrepos: %s\n" % os.path.join(TMP, "elsewhere"))
    i = info(d)
    check("project keys are read", i["project"].get("deploy") == "make deploy ENV=dev", str(i["project"]))
    check("a <placeholder> is not a value", "dev-url" not in i["project"])
    check("a lesson is not read as a key", "port" not in i["project"] and len(i["project"]) == 7, str(i["project"]))
    check("scheme and device fill in the test command",
          i["test"] == "xcodebuild test -scheme 'My Shop' -destination 'platform=iOS Simulator,name=iPhone 17 Pro'", i["test"])
    names = [s["name"] for s in i["siblings"]]
    check("listed siblings are used, not the ones sharing a name", names == ["storefront", "billing-thing"], str(names))
    check("a listed sibling is found in the owner's repo folder", i["siblings"][1]["path"] == far)
    check("a listed sibling that is not here is said", "gone-away" in i["siblings_note"], i["siblings_note"])
    check("pr-base is not used when origin has no such branch, and that is said",
          i["base"] == "main" or i["base"] is None, i["base"])
    git(d, "update-ref", "refs/remotes/origin/main", "HEAD")
    check("a missing pr-base is named", "names develop" in info(d)["base_why"], info(d)["base_why"])
    git(d, "update-ref", "refs/remotes/origin/develop", "HEAD")
    check("pr-base is used when origin has it", info(d)["base"] == "develop")
    put(os.path.join(d, ".autofeature", "project.md"), "ios-scheme: a'; touch %s/pwned; '\nios-device: b\n" % TMP)
    cmd = info(d)["test"].replace("xcodebuild", "true", 1)
    subprocess.run(["sh", "-c", cmd])
    check("a scheme cannot break out of the command", not os.path.exists(os.path.join(TMP, "pwned")), cmd)
    os.remove(os.path.join(d, ".autofeature", "project.md"))
    i = info(d)
    check("without a project file the placeholders stay", "<scheme>" in i["test"] and i["project"] == {})
    check("without one, siblings share the name", [s["name"] for s in i["siblings"]] == ["shop-api"], str(i["siblings"]))
    git(d, "worktree", "add", "-q", "-b", "x", os.path.join(TMP, "a", "shop-wt"))
    check("a second working copy is not a sibling", [s["name"] for s in info(d)["siblings"]] == ["shop-api"])
    other = repo("roots", "shop-admin", package_DOT_json='{"dependencies": {"react": "1"}}')
    names = [s["path"] for s in info(d, CLAUDE_PLUGIN_OPTION_REPOS_FOLDER=os.path.join(TMP, "roots"))["siblings"]]
    check("the Repos folder setting is searched", other in names, str(names))


def test_folder_of_repos():
    for n in range(30):
        os.makedirs(os.path.join(TMP, "many", "r%d" % n, ".git"))
        put(os.path.join(TMP, "many", "r%d" % n, "Package.swift"))
    out = run("af-detect", os.path.join(TMP, "many"))[1]
    check("a folder of repos is two lines, not a list", len(out.splitlines()) == 2 and "30 of them" in out, out[:300])
    mono = repo("mono", api__package_DOT_json='{"dependencies": {"express": "1"}}')
    check("a repo kept in parts still lists them", [p["folder"] for p in info(mono)["parts"]] == ["api"])


def test_context():
    d = repo("ctx", _DOT_autofeature__project_DOT_md=PROJECT)
    put(OWNER, "# Owner\n\n- Never delete files.\n")
    put(os.path.join(d, ".autofeature", "checkpoints", "1-a.md"), "next_step: ship\n\nStatus: SHIPPED\n")
    put(os.path.join(d, ".autofeature", "checkpoints", "2-b.md"), "next_step: verify\n")
    lines = run("af-context", "build", d)[1].splitlines()
    text = "\n".join(lines)
    check("the owner's words are on the page first", "owner file" in lines[0] and "Never delete files" in text, text[:200])
    check("lessons are on the page", "3001 is taken" in text)
    first, second = [next(l for l in lines if n in l) for n in ("1-a.md", "2-b.md")]
    check("a shipped checkpoint says it is finished", "finished" in first and "finished" not in second)
    put(OWNER, "".join("- rule %d\n" % n for n in range(500)))
    text = run("af-context", "build", d)[1]
    check("a long owner file is cut, and says so", "rule 59" in text and "rule 60\n" not in text and "440 more" in text)
    os.remove(OWNER)
    rc, text = run("af-context", "build", d)
    check("no owner file: nothing printed about it, exit 0", rc == 0 and "owner file" not in text)


def test_signins():
    tools = os.path.join(TMP, "tools")
    for name, body in (("gh", "echo SECRET; exit 0"), ("az", "echo SECRET >&2; exit 1"), ("gcloud", "sleep 30")):
        put(os.path.join(tools, name), "#!/bin/sh\n%s\n" % body)
        os.chmod(os.path.join(tools, name), 0o755)
    env = {"PATH": tools + ":/usr/bin:/bin", "AF_SIGNINS_LIMIT": "1"}
    d = repo("sign", _DOT_autofeature__project_DOT_md=PROJECT)
    rc, out = run("af-signins", cwd=d, **env)
    check("the project file's tools are checked", "gh signed in" in out and "az NOT SIGNED IN" in out and rc == 1, out)
    check("it says how to fix it", "az login" in out)
    check("what a tool prints is never shown", "SECRET" not in out)
    t = time.time()
    rc, out = run("af-signins", "gcloud", "gh", cwd=d, **env)
    check("a tool that hangs is given up on", "NO ANSWER" in out and rc == 1 and time.time() - t < 10, out)
    check("all signed in: exit 0", run("af-signins", "gh", cwd=d, **env)[0] == 0)
    rc, out = run("af-signins", "rm -rf /", cwd=d, **env)
    check("a name it does not know is not run", rc == 2 and "not one it can check" in out, out)
    check("nothing listed: exit 0", run("af-signins", cwd=TMP, **env)[0] == 0)


def main():
    try:
        for t in (test_detect, test_folder_of_repos, test_context, test_signins):
            t()
    finally:
        shutil.rmtree(TMP, ignore_errors=True)
    print("%d checks, %d failed" % (COUNT[0], len(FAILED)))
    sys.exit(1 if FAILED else 0)


if __name__ == "__main__":
    main()
