#!/usr/bin/env python3
"""award.py: self-test for bin/af-award-failures, bin/af-award-compare, bin/af-award-au-diff and af-award-db's choice of database.

    python3 evals/checks/award.py

Needs no database, no network and no model. A stub service in a temp folder stands in for the
compliance service, and af-award-compare is run against canned query answers through a stub
af-award-db. Every behaviour is checked both ways. Prints one line per check, exits 1 on any FAIL.
"""
import importlib.machinery
import importlib.util
import json
import os
import shutil
import subprocess
import sys
import tempfile

HERE = os.path.dirname(os.path.abspath(__file__))
BIN = os.path.normpath(os.path.join(HERE, "..", "..", "bin"))
TMP = tempfile.mkdtemp(prefix="af-award-")
sys.dont_write_bytecode = True
FAILED, COUNT = [], [0]


def check(name, ok, why=""):
    COUNT[0] += 1
    print("ok   %s" % name if ok else "FAIL %s: %s" % (name, str(why)[-400:]))
    if not ok:
        FAILED.append(name)


def load(name):
    loader = importlib.machinery.SourceFileLoader(name.replace("-", "_"), os.path.join(BIN, name))
    mod = importlib.util.module_from_spec(importlib.util.spec_from_loader(loader.name, loader))
    loader.exec_module(mod)
    return mod


def run(args, cwd=TMP, **env):
    e = {k: v for k, v in os.environ.items() if k not in ("DATABASE_URL", "AWARD_SVC", "AWARD_DB_PORT")}
    e.update(env)
    r = subprocess.run(args, cwd=cwd, env=e, capture_output=True, text=True)
    return r.returncode, r.stdout + r.stderr


# ---------- af-award-failures ----------
def report(name, tests, broken=()):
    files = [{"name": "/x/test/a.test.ts", "status": "failed" if "failed" in tests.values() else "passed",
              "assertionResults": [{"fullName": n, "status": s} for n, s in tests.items()]}]
    files += [{"name": "/x/test/%s" % b, "status": "failed", "message": "boom", "assertionResults": []} for b in broken]
    p = os.path.join(TMP, name)
    json.dump({"testResults": files}, open(p, "w"))
    return p


F = os.path.join(BIN, "af-award-failures")
was = report("was.json", {"one": "passed", "two": "failed", "three": "passed"})
code, out = run([F, was, was])
check("failures: the same run passes, known failures and all", code == 0 and "GATE PASSED" in out, out)
code, out = run([F, was, report("n1.json", {"one": "failed", "two": "passed", "three": "passed"})])
check("failures: the same count with a different name fails", code == 3 and "a.test.ts :: one" in out, out)
code, out = run([F, was, report("n2.json", {"one": "passed", "two": "failed"})])
check("failures: a test that has gone fails", code == 3 and "three" in out, out)
why = os.path.join(TMP, "gone.tsv")
open(why, "w").write("a.test.ts :: three\tReplaced by four, which checks more\n")
code, out = run([F, was, os.path.join(TMP, "n2.json"), "--gone", why])
check("failures: a test that has gone passes with a reason", code == 0 and "explained: 1" in out, out)
open(why, "w").write("a.test.ts :: three\tno\n*\tA reason that is long enough\n")
code, out = run([F, was, os.path.join(TMP, "n2.json"), "--gone", why])
check("failures: not without one, nor all at once", code == 3 and out.count("NOT EXPLAINED") == 2, out)
open(why, "w").write("a.test.ts :: one\tExplained away, which must not work\n")
code, out = run([F, was, os.path.join(TMP, "n1.json"), "--gone", why])
check("failures: a new failure cannot be explained away", code == 3 and "matches nothing now" in out, out)
code, out = run([F, was, report("n3.json", {"one": "passed", "two": "failed", "three": "passed"}, ["b.test.ts"])])
check("failures: a file that did not load fails", code == 3 and "b.test.ts" in out, out)
code, out = run([F, was, report("n5.json", {"one": "passed", "three": "passed"})])
check("failures: a known failure that did not run is not fixed", code == 3 and "FIXED, failed in the baseline and passed now: 0" in out
      and "a.test.ts :: two" in out, out)
code, out = run([F, was, report("n6.json", {"one": "passed", "two": "passed", "three": "passed"})])
check("failures: one that passes now is fixed", code == 0 and "FIXED, failed in the baseline and passed now: 1" in out, out)
code, out = run([F, was, report("n4.json", {})])
check("failures: a run of no tests is not a result", code == 2, out)

# ---------- af-award-db: which database `local` means ----------
SVC = os.path.join(TMP, "svc")
for d in ("db", "src/awards", "src/rules", "scripts/lib", ".autofeature/run-state"):
    os.makedirs(os.path.join(SVC, d))
open(os.path.join(SVC, "db/schema.sql"), "w").close()
open(os.path.join(SVC, "scripts/lib/psql.sh"), "w").close()
DB = os.path.join(BIN, "af-award-db")
SHOW = [DB, "local", "-c", 'printf "[%s]" "${DATABASE_URL:-none}"']
code, out = run(SHOW, SVC)
check("db: with nothing set it is the container", code == 0 and "[none]" in out, out)
with open(os.path.join(SVC, ".autofeature/run-state/local-db"), "w") as f:
    f.write("award_test_map_x_003\n")
code, out = run(SHOW, SVC)
check("db: the copy af-award-build chose is used", "/award_test_map_x_003]" in out and "@localhost:" in out, out)
code, out = run(SHOW, SVC, DATABASE_URL="postgres://u:p@127.0.0.1:5999/mine")
check("db: an address in the environment still wins", "[postgres://u:p@127.0.0.1:5999/mine]" in out, out)
with open(os.path.join(SVC, ".env"), "w") as f:
    f.write("DATABASE_URL=postgres://u:p@db.example.com:5432/award\n")
code, out = run(SHOW, SVC)
check("db: a remote .env is refused with a copy chosen too", code == 78 and "STOP" in out, out)
with open(os.path.join(SVC, ".env"), "w") as f:
    f.write("DATABASE_URL=postgres://u:p@127.0.0.1:55642/award?sslmode=disable\n")
code, out = run(SHOW, SVC)
check("db: only the name changes in a local .env address",
      "[postgres://u:p@127.0.0.1:55642/award_test_map_x_003?sslmode=disable]" in out, out)
os.makedirs(os.path.join(SVC, "db/migrations"))
open(os.path.join(SVC, "db/migrations/101_a.sql"), "w").close()
open(os.path.join(SVC, ".autofeature/run-state/local-db.migrations"), "w").write("101_a.sql\n")
code, out = run(SHOW, SVC)
check("db: no warning while the copy has every migration", code == 0 and "WARNING" not in out, out)
open(os.path.join(SVC, "db/migrations/102_b.sql"), "w").close()
code, out = run(SHOW, SVC)
check("db: a migration added after the copy was built is named", code == 0 and "WARNING" in out and "102_b.sql" in out
      and "101_a.sql" not in out.split("WARNING")[1], out)

# ---------- af-award-au-diff ----------
AU = os.path.join(TMP, "au")
os.makedirs(os.path.join(AU, "test/au-regression/fixtures/price"))
fx = os.path.join(AU, "test/au-regression/fixtures/price/MA000001.json")
case = {"body": {"engine": {"readingsVersion": "aaa"}, "results": [{"total": "100.00", "notes": ["The old note."]}]}}
json.dump({"c1": case, "c2": case}, open(fx, "w"))
subprocess.run(["git", "init", "-q", AU])
subprocess.run(["git", "-C", AU, "add", "-A"])
subprocess.run(["git", "-C", AU, "-c", "user.name=t", "-c", "user.email=t@t", "commit", "-q", "-m", "x"])
AD = os.path.join(BIN, "af-award-au-diff")
words = json.loads(json.dumps(case))
words["body"]["engine"]["readingsVersion"] = "bbb"
words["body"]["results"][0]["notes"] = ["A new note, naming cl 28.5."]
json.dump({"c1": words, "c2": case}, open(fx, "w"))
code, out = run([AD], AU)
check("au-diff: wording and a stamp alone pass, and say no dollar moved", code == 0 and "No dollar figure moved" in out
      and "1 wording" in out and "1 stamp" in out, out)
money = json.loads(json.dumps(words))
money["body"]["results"][0]["total"] = "99.50"
json.dump({"c1": money, "c2": case}, open(fx, "w"))
code, out = run([AD], AU)
check("au-diff: a total that moved fails and is shown", code == 3 and "body.results[].total" in out and "99.50" in out, out)
json.dump({"c1": words}, open(fx, "w"))
code, out = run([AD], AU)
check("au-diff: a case that went fails", code == 3 and "1 gone" in out, out)

# ---------- af-award-compare ----------
C = load("af-award-compare")
same = C.words("Clause 28.5 applies if clause 28.7(b) does. The employee\u2019s leave.", "28.5", "General Retail")
check("compare: the award's own numbers and quotes are not differences",
      same == C.words("Clause 22.5 applies if clause 22.7(b) does. The employee's leave.", "22.5", "Fast Food"), same)
check("compare: a word that matters is", "in writing" in C.changed(
    C.words("They may agree in writing to time off."), C.words("They may agree to time off.")))
check("compare: a dollar amount is not a clause number", "$22.50" in C.words("pay $22.50 per week", "22.1"),
      C.words("pay $22.50 per week", "22.1"))
check("compare: a citation gives every sub-clause", C.leaf_refs("20.7(b), 20.7(c), E.6.1") == {"20.7", "E.6.1"},
      C.leaf_refs("20.7(b), 20.7(c), E.6.1"))

STUB = r'''#!/usr/bin/env python3
import json, os, sys
if sys.argv[1] == "path":
    print(os.environ["STUB_SVC"]); sys.exit(0)
sql = os.environ["AF_SQL"]
A = ["MA000001", "MA000002", "MA000003"]
def out(rows): print(json.dumps(rows)); sys.exit(0)
if "DISTINCT instrument_id" in sql: out([{"a": a} for a in A])
if "information_schema" in sql:
    out([{"t": "rule_t%d" % i, "c": "instrument_id"} for i in range(25)] +
        [{"t": t, "c": c} for t in ("rule_clause_label", "rule_coverage", "rule_toil")
         for c in ("instrument_id", "clauses", "key" if t == "rule_clause_label" else "x")])
if "FROM fwc_award" in sql: out([{"a": a, "n": "Test %s Award 2020" % a} for a in A])
if "FROM rule_clause_label" in sql:
    out([{"a": "MA000001", "k": "toil", "cl": "21.3"}, {"a": "MA000002", "k": "toil", "cl": "23.5"},
         {"a": "MA000001", "k": "alone", "cl": "9"}, {"a": "MA000003", "k": "own", "cl": "4"}])
if "FROM rule_toil" in sql: out([{"a": "MA000001", "k": "", "cl": "21.3"}, {"a": "MA000002", "k": "", "cl": "23.5"}])
if "FROM fwc_clause" in sql:
    t = "An employer and employee may agree %sthat the employee takes time off instead of being paid for overtime worked under this clause."
    out([{"a": "MA000001", "c": "21.3", "t": t % "in writing "}, {"a": "MA000002", "c": "23.5", "t": t % ""},
         {"a": "MA000003", "c": "20.7", "t": t % ""}])
if "FROM rule_coverage" in sql: out([])
out([])
'''
stubs = os.path.join(TMP, "bin")
os.makedirs(stubs)
shutil.copy(os.path.join(BIN, "af-award-compare"), stubs)
for name, body in (("af-award-db", STUB),
                   ("npx", '#!/bin/sh\necho \'AF[{"a":"MA000001","i":"shared-q","c":"1","q":"Q?"},{"a":"MA000002","i":"shared-q","c":"2","q":"Q?"}]\'\n')):
    with open(os.path.join(stubs, name), "w") as f:
        f.write(body)
    os.chmod(os.path.join(stubs, name), 0o755)
subprocess.run(["git", "init", "-q", SVC])
open(os.path.join(SVC, "src/list.ts"), "w").write('const A = ["MA000001", "MA000002"];\n')
open(os.path.join(SVC, "src/comment.ts"), "w").write("// MA000001 and MA000002 only\nexport const x = 1;\n")
cmp_ = [os.path.join(stubs, "af-award-compare"), "MA000003"]
env = {"STUB_SVC": SVC, "PATH": stubs + os.pathsep + os.environ["PATH"]}
code, out = run(cmp_, SVC, **env)
listing = open(os.path.join(SVC, ".autofeature/awards/MA000003/compare.md")).read()
check("compare: open items exit 3", code == 3 and "OPEN:" in out, out)
for want in ("[ ] `KEY:rule_clause_label:toil`", "[ ] `KEY:rule_toil` rule_toil: MA000001, MA000002 have rows", "`WORDS:20.7:MA000002:23.5:rule_clause_label`",
             "`ALMOST:20.7:MA000001:21.3`", "[in writing -> nothing]", "[ ] `CHOICE:shared-q`", "[ ] `CODE:src/list.ts`"):
    check("compare: lists %s" % want, want in listing, listing)
check("compare: what one award alone has is for reading", "- rule_clause_label `alone`" in listing, listing)
check("compare: an award named only in a comment is not listed", "comment.ts" not in listing, listing)
settled = os.path.join(SVC, ".autofeature/awards/MA000003-compare-settled.tsv")
open(settled, "w").write("KEY:*\tThis award has no such clause\nCODE:src/list.ts\tno\nOLD:thing\tA reason that is long enough\n")
code, out = run(cmp_, SVC, **env)
check("compare: a prefix settles, a line with no reason does not, a stale line is named",
      code == 3 and "NOT SETTLED, no reason given: CODE:src/list.ts" in out and "matches nothing now, in the settled file: OLD:thing" in out
      and "[x] `KEY:rule_clause_label:toil`" in open(os.path.join(SVC, ".autofeature/awards/MA000003/compare.md")).read(), out)
open(settled, "w").write("KEY:*\tcl 99.4 has no such rule\nWORDS:*\tcl 20.7 says something else\n")
code, out = run(cmp_, SVC, **env)
listing = open(os.path.join(SVC, ".autofeature/awards/MA000003/compare.md")).read()
check("compare: a reason citing a clause the award does not have does not settle",
      "NOT SETTLED, the reason cites 99.4" in out and "[ ] `KEY:rule_clause_label:toil`" in listing, out)
check("compare: a settled line shows what its reason cites", "cites cl 20.7 An employer and employee may agree" in listing, listing)
open(settled, "w").write("".join("%s:*\tSettled for the test with a reason\n" % k for k in ("KEY", "WORDS", "STATUS", "ALMOST", "CHOICE", "CODE")))
code, out = run(cmp_, SVC, **env)
check("compare: everything settled exits 0", code == 0 and "ALL SETTLED" in out, out)

print("%d checks, %d failed" % (COUNT[0], len(FAILED)))
sys.exit(1 if FAILED else 0)
