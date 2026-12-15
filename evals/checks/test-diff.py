#!/usr/bin/env python3
"""Self-test for bin/af-test-diff. Builds throwaway repos in a temp folder, needs no network.

Run: python3 evals/checks/test-diff.py
Prints one line per check (ok / FAIL) and exits 1 if any failed.
"""
import json
import os
import shutil
import subprocess
import sys
import tempfile

HERE = os.path.dirname(os.path.abspath(__file__))
SCRIPT = os.path.join(HERE, "..", "..", "bin", "af-test-diff")
TMP = tempfile.mkdtemp(prefix="af-test-diff-")
FAILED = []
COUNT = [0]


def run(cmd, cwd):
    return subprocess.run(cmd, cwd=cwd, stdout=subprocess.PIPE, stderr=subprocess.STDOUT)


def git(repo, *args):
    p = run(["git", "-c", "user.name=t", "-c", "user.email=t@t"] + list(args), repo)
    if p.returncode != 0:
        raise RuntimeError("git %s: %s" % (args, p.stdout.decode()))


def write(repo, rel, text):
    full = os.path.join(repo, rel)
    os.makedirs(os.path.dirname(full), exist_ok=True)
    with open(full, "w") as f:
        f.write(text)


def make_repo(name, files):
    repo = os.path.join(TMP, name)
    os.makedirs(repo)
    git(repo, "init", "-q")
    for rel, text in files.items():
        write(repo, rel, text)
    git(repo, "add", "-A")
    git(repo, "commit", "-q", "-m", "base")
    return repo


def tool(repo, *args):
    p = subprocess.run([sys.executable, SCRIPT] + list(args) + [repo], stdout=subprocess.PIPE,
                       stderr=subprocess.STDOUT, env=dict(os.environ, AF_STATE_DIR=os.path.join(TMP, "state")))
    return p.returncode, p.stdout.decode()


def check(name, ok, why=""):
    COUNT[0] += 1
    if ok:
        print("ok   " + name)
    else:
        FAILED.append(name)
        print("FAIL %s: %s" % (name, why))


def has(out, kind, path=None):
    return any(l.startswith("af-test-diff: " + kind) and (path is None or path in l) for l in out.split("\n"))


TEST_JS = "describe('a', () => {\n  it('one', () => {\n    expect(1).toBe(1)\n  })\n  it('two', () => {\n    expect(2).toBe(2)\n  })\n})\n"


def main():
    # clean repo
    r = make_repo("clean", {"src/a.js": "x\n", "src/a.test.js": TEST_JS})
    code, out = tool(r)
    check("clean repo prints CLEAN, exit 0", code == 0 and "CLEAN base=" in out, out)
    check("clean repo has no finding lines", not has(out, "DELETED") and not has(out, "SKIPPED"), out)

    # deleted vs renamed vs moved test file
    r = make_repo("del", {"src/a.js": "x\n", "src/a.test.js": TEST_JS, "src/b.test.js": TEST_JS.replace("'a'", "'b'")})
    os.remove(os.path.join(r, "src/a.test.js"))
    code, out = tool(r)
    check("deleted test file is found", code == 1 and has(out, "DELETED", "src/a.test.js"), out)
    r = make_repo("ren", {"src/a.js": "x\n", "src/a.test.js": TEST_JS})
    git(r, "mv", "src/a.test.js", "src/renamed.test.js")
    code, out = tool(r)
    check("renamed (staged) test file is not reported", code == 0 and "CLEAN" in out, out)
    r = make_repo("ren2", {"src/a.js": "x\n", "src/a.test.js": TEST_JS})
    os.rename(os.path.join(r, "src/a.test.js"), os.path.join(r, "src/elsewhere.test.js"))
    code, out = tool(r)
    check("renamed but not staged test file is not reported", code == 0 and "CLEAN" in out, out)
    r = make_repo("ren3", {"src/a.js": "x\n", "src/a.test.js": TEST_JS})
    git(r, "mv", "src/a.test.js", "src/a2.test.js")
    write(r, "src/a2.test.js", TEST_JS + "// note\n")
    code, out = tool(r)
    check("renamed with a small edit is not reported", code == 0 and "CLEAN" in out, out)

    # skips
    r = make_repo("skip", {"src/a.test.js": TEST_JS})
    write(r, "src/a.test.js", TEST_JS.replace("  it('two'", "  it.skip('two'"))
    code, out = tool(r)
    check("added .skip( is found", code == 1 and has(out, "SKIPPED", "src/a.test.js:5"), out)
    r = make_repo("skip2", {"src/a.js": "x\n", "src/a.test.js": TEST_JS})
    write(r, "src/new.test.js", "it.skip('later', () => {})\nxit('x', () => {})\n")
    code, out = tool(r)
    check("skip in a test file the run created is not found", code == 0 and "CLEAN" in out, out)
    r = make_repo("skip3", {"src/a.test.js": TEST_JS.replace("  it('two'", "  it.skip('two'")})
    write(r, "src/a.test.js", "// header\n" + TEST_JS.replace("  it('two'", "  it.skip('two'"))
    code, out = tool(r)
    check("a skip that was already there is not found", code == 0 and "CLEAN" in out, out)
    r = make_repo("skip4", {"src/a.test.js": "// top\n" + TEST_JS.replace("  it('two'", "  it.skip('two'")})
    moved = TEST_JS.replace("  it('two'", "  it.skip('two'")
    write(r, "src/a.test.js", moved + "// top\n")
    code, out = tool(r)
    check("a moved skip line is not found", code == 0 and "CLEAN" in out, out)
    r = make_repo("skip5", {"src/a.test.py": "def test_a():\n    assert 1\n"})
    write(r, "src/a.test.py", "import pytest\n@pytest.mark.skip\ndef test_a():\n    assert 1\n")
    code, out = tool(r)
    check("added @pytest.mark.skip is found", code == 1 and has(out, "SKIPPED"), out)
    r = make_repo("skip6", {"src/a.test.js": TEST_JS})
    write(r, "src/a.test.js", TEST_JS.replace("expect(2)", "expect(cursor.skip(2))"))
    code, out = tool(r)
    check("a plain cursor.skip( call is not mistaken for a skipped test", code == 0, out)

    # assertions
    r = make_repo("asrt", {"src/a.test.js": TEST_JS})
    write(r, "src/a.test.js", TEST_JS.replace("    expect(2).toBe(2)\n", ""))
    code, out = tool(r)
    check("a removed expect( is found", code == 1 and has(out, "FEWER ASSERTIONS", "src/a.test.js"), out)
    r = make_repo("asrt2", {"src/a.test.js": TEST_JS})
    write(r, "src/a.test.js", TEST_JS.replace("expect(2).toBe(2)", "expect(3).toBe(3)"))
    code, out = tool(r)
    check("an expect( replaced by a different expect( is not found", code == 0 and "CLEAN" in out, out)
    r = make_repo("asrt3", {"src/a.js": "assert(1)\nassert(2)\nassert(3)\n", "src/a.test.js": TEST_JS})
    write(r, "src/a.js", "assert(1)\n")
    code, out = tool(r)
    check("a source file with fewer asserts is not found", code == 0 and "CLEAN" in out, out)

    # test cases
    r = make_repo("case", {"src/a.test.js": TEST_JS})
    write(r, "src/a.test.js", "describe('a', () => {\n  it('one', () => {\n    expect(1).toBe(1)\n  })\n})\n")
    code, out = tool(r)
    check("a removed test case is found", code == 1 and has(out, "FEWER TESTS", "src/a.test.js"), out)
    r = make_repo("case2", {"src/a.test.js": TEST_JS})
    write(r, "src/a.test.js", TEST_JS.replace("})\n})\n", "})\n  it('three', () => {\n    expect(3).toBe(3)\n  })\n})\n"))
    code, out = tool(r)
    check("an added test case is not found", code == 0 and "CLEAN" in out, out)
    r = make_repo("case3", {"src/a.test.js": TEST_JS, "src/b.test.js": "it('x', () => { expect(0).toBe(0) })\n"})
    write(r, "src/b.test.js", "")
    write(r, "src/c.test.js", "it('x', () => { expect(0).toBe(0) })\n")
    code, out = tool(r)
    check("a test moved into a new file is not found", code == 0 and not has(out, "FEWER"), out)

    # uncommitted and committed
    r = make_repo("unstaged", {"src/a.test.js": TEST_JS})
    write(r, "src/a.test.js", TEST_JS.replace("  it('two'", "  it.only('two'"))
    code, out = tool(r)
    check("an unstaged change is found", code == 1 and has(out, "SKIPPED"), out)
    r = make_repo("committed", {"src/a.test.js": TEST_JS})
    git(r, "branch", "-m", "main")
    git(r, "checkout", "-q", "-b", "feature/x")
    write(r, "src/a.test.js", TEST_JS.replace("  it('two'", "  it.only('two'"))
    git(r, "commit", "-q", "-am", "narrow")
    code, out = tool(r, "--base", "main")
    check("a committed change is found with --base", code == 1 and has(out, "SKIPPED"), out)
    code, out = tool(r)
    check("with no base and no origin only uncommitted work is looked at", code == 0 and "CLEAN" in out, out)

    # config
    r = make_repo("cfg", {"jest.config.js": "module.exports = {\n  testTimeout: 5000,\n}\n", "src/a.js": "x\n"})
    write(r, "jest.config.js", "module.exports = {\n  testTimeout: 5000,\n  testPathIgnorePatterns: ['/slow/'],\n}\n")
    code, out = tool(r)
    check("a config change adding an ignore pattern is found", code == 1 and has(out, "CONFIG", "jest.config.js"), out)
    r = make_repo("cfg2", {"jest.config.js": "module.exports = {\n  testTimeout: 5000,\n}\n", "src/a.js": "x\n"})
    write(r, "jest.config.js", "module.exports = {\n  testTimeout: 9000,\n}\n")
    code, out = tool(r)
    check("a config change to a timeout is not found", code == 0 and "CLEAN" in out, out)
    pk = '{\n  "name": "x",\n  "jest": {\n    "testTimeout": 5000\n  },\n  "files": ["a"]\n}\n'
    r = make_repo("pkg", {"package.json": pk})
    write(r, "package.json", pk.replace('"testTimeout": 5000', '"testPathIgnorePatterns": ["/slow/"]'))
    code, out = tool(r)
    check("an ignore pattern in the jest block of package.json is found", code == 1 and has(out, "CONFIG", "package.json"), out)
    r = make_repo("pkg2", {"package.json": pk})
    write(r, "package.json", pk.replace('"files": ["a"]', '"files": ["a", "exclude-me"]'))
    code, out = tool(r)
    check("an exclude word outside the jest block of package.json is not found", code == 0 and "CLEAN" in out, out)

    # output forms and errors
    r = make_repo("js", {"src/a.test.js": TEST_JS})
    os.remove(os.path.join(r, "src/a.test.js"))
    code, out = tool(r, "--json")
    try:
        data = json.loads(out)
        good = code == 1 and data["findings"][0]["kind"] == "DELETED" and data["findings"][0]["path"] == "src/a.test.js" and data["base"]
    except (ValueError, KeyError, IndexError):
        good = False
    check("--json parses and carries the finding", good, out)
    r = make_repo("js2", {"src/a.test.js": TEST_JS})
    code, out = tool(r, "--json")
    try:
        data = json.loads(out)
        good = code == 0 and data["findings"] == []
    except ValueError:
        good = False
    check("--json on a clean repo has no findings, exit 0", good, out)
    plain = os.path.join(TMP, "plain")
    os.makedirs(plain)
    code, out = tool(plain)
    check("a folder that is not a repo exits 2", code == 2 and out.startswith("af-test-diff: "), out)
    code, out = tool(r, "--base", "no-such-ref")
    check("a bad ref exits 2", code == 2 and out.startswith("af-test-diff: "), out)
    code, out = tool(r, "--base", "HEAD")
    check("a good ref exits 0 on a clean repo", code == 0, out)

    print("%d checks, %d failed" % (COUNT[0], len(FAILED)))
    return 1 if FAILED else 0


if __name__ == "__main__":
    try:
        rc = main()
    finally:
        shutil.rmtree(TMP, ignore_errors=True)
    sys.exit(rc)
