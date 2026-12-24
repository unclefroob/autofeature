#!/usr/bin/env python3
"""award-workflows.py: self-test for the award workflow scripts, their run files and the batch diff.

    python3 evals/checks/award-workflows.py

Needs node, and no database, network or model. Each workflow is made into a run file by
bin/af-award-run-file, the way a command starts it, and run with stand-in agents that answer from a
fixed table, in both of its modes. Covers:
  af-award-run-file        a new folder per run, args inside run.js, --copy repoints paths, bad input refused
  award-verify.js          each and batched mode give the same sorting: clean, internal fields only, a real
                           fault (with who it underpays), unresolved when no ruling comes back, skipped
                           when a reader gives no answer; Hospitality's three roster kinds are listed
  award-scenarios.js       batched mode; the adjudicator is given the customer choices and a choice is
                           not a defect; a record whose lines do not make up its total is listed first
  award-map-clauses.js     the nearest award reaches the prompt; exact repeat defects are dropped
  award-clause-audit.js    what the app does reaches every auditor
  af-award-verify-batch    split writes blind files without the shipped rows; diff sorts like the workflow
Prints one line per check, exits 1 on any FAIL.
"""
import json
import os
import shutil
import subprocess
import sys
import tempfile

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.normpath(os.path.join(HERE, "..", ".."))
BIN = os.path.join(ROOT, "bin")
TMP = tempfile.mkdtemp(prefix="af-award-wf-")
FAILED, COUNT = [], [0]


def check(name, ok, why=""):
    COUNT[0] += 1
    print("ok   %s" % name if ok else "FAIL %s: %s" % (name, str(why)[-600:]))
    if not ok:
        FAILED.append(name)


if not shutil.which("node"):
    print("SKIP: node is not installed")
    sys.exit(0)

# A stand-in service: af-award-run-file and af-award-verify-batch find it by its folders.
SVC = os.path.join(TMP, "svc")
AW = os.path.join(SVC, ".autofeature", "awards", "MA000099")
for d in ("db", "src/awards", AW):
    os.makedirs(os.path.join(SVC, d), exist_ok=True)
open(os.path.join(SVC, "db/schema.sql"), "w").close()

SPAN = {"day_of_week": 1, "worker_type": None, "time_from": "07:00:00", "time_to": "21:00:00"}
ROSTER = {"kind": "max_daily_hours", "value": 10, "value_secondary": None, "window_days": 1, "overtime_consequence": "none"}
COND = {"hour_type": "ordinary", "days_of_week": [0], "time_from": None, "time_to": None, "public_holiday": None,
        "ot_hours_from": None, "ot_hours_to": None, "priority": 5, "worker_type": None, "whole_shift": False,
        "qualifying_window": False}
rows = [
    {"tbl": "rule_span", "clause": "1.1", "clauseText": "T1 clean: Monday 7.00 am to 9.00 pm.", "predicate": SPAN},
    {"tbl": "rule_roster", "clause": "2.1", "clauseText": "T2 FAULT: no more than 11.5 hours a day.", "predicate": ROSTER},
    {"tbl": "rule_roster", "clause": "3.1", "clauseText": "T3 internal: no more than 10 hours a day.", "predicate": dict(ROSTER, window_days=7)},
    {"tbl": "rule_condition", "clause": "4.1", "clauseText": "T4 internal: Sunday 150%.", "predicate": COND},
    {"tbl": "rule_roster", "clause": "5.1", "clauseText": "T5 SILENT: no more than 12 hours a day.", "predicate": dict(ROSTER, value=12)},
    {"tbl": "rule_span", "clause": "6.1", "clauseText": "T6 NOANSWER: Tuesday.", "predicate": dict(SPAN, day_of_week=2)},
]
span_r = {"dayOfWeek": 1, "workerType": None, "timeFrom": "07:00", "timeTo": "21:00", "reasoning": "r"}
ros_r = {"kind": "max_daily_hours", "value": 10, "valueSecondary": None, "windowDays": 1, "overtimeConsequence": "none", "reasoning": "r"}
cond_r = {"hourType": "ordinary", "daysOfWeek": [0], "timeFrom": None, "timeTo": None, "publicHoliday": None, "otHoursFrom": None,
          "otHoursTo": None, "priority": 3, "workerType": None, "wholeShift": False, "qualifyingWindow": False, "reasoning": "r"}
ANSWERS = {"T1": [span_r], "T2": [dict(ros_r, value=11.5)], "T3": [ros_r], "T4": [cond_r], "T5": [dict(ros_r, value=9)]}

SCEN = [
    {"id": "plain", "title": "a plain shift", "situation": "s", "probes": "p", "input": {}, "expect": "priced",
     "clauses": [{"clause": "29.2", "heading": None, "text": "pay 125%"}],
     "engine": {"outcome": "priced", "total": "100.00", "segments": [{"amount": "100.00"}]}},
    {"id": "choice-meal", "title": "a recorded choice", "situation": "s", "probes": "p", "input": {}, "expect": "priced",
     "clauses": [{"clause": "16.3(a)", "heading": None, "text": "meal break"}],
     "engine": {"outcome": "priced", "total": "120.00", "segments": [{"amount": "100.00"}], "minimumPayments": [{"amount": "20.00"}],
                "mealBreakPayment": None, "waitingToBePaid": None, "allPurposeAllowances": None, "higherDuties": None}},
    {"id": "short-record", "title": "a record missing a line", "situation": "s", "probes": "p", "input": {}, "expect": "priced",
     "clauses": [{"clause": "30.1", "heading": None, "text": "x"}],
     "engine": {"outcome": "priced", "total": "130.00", "segments": [{"amount": "100.00"}]}},
]
CHOICES = [{"clause": "16.3", "question": "Does the late meal payment run from 5 or 6 hours?", "suggested": "5", "options": ["5: from 5 hours", "6: from 6 hours"]}]

STUB = r'''
const ANSWERS = %s
const calls = []
const key = (t) => (t.match(/T\d/) || [''])[0]
async function agent(prompt, opts) {
  const label = opts.label || ''
  calls.push({ label, prompt, model: opts.model })
  if (label.startsWith('read:batch')) {
    const answers = []
    for (const m of prompt.matchAll(/^\[(\d+)\] table (\S+), cited as "[^"]*"[^\n]*\n"""\n([\s\S]*?)\n"""/gm)) {
      const a = ANSWERS[key(m[3])]
      if (a) answers.push({ g: Number(m[1]), items: a })
    }
    return { answers }
  }
  if (label.startsWith('read:')) {
    const t = prompt.split('"""\n')[1].split('\n"""')[0]
    const a = ANSWERS[key(t)]
    if (!a) return null
    return label.includes(':A') || label.includes(':B') ? (prompt.includes('MORE THAN ONE') ? { items: a } : a[0]) : null
  }
  if (label.startsWith('skeptic:')) {
    const rulings = []
    for (const m of prompt.matchAll(/^\[(\d+)\] (\S+) cl \S+, \d+ row\(s\)\nCLAUSE TEXT:\n"""\n([^\n]*)/gm)) {
      if (m[3].includes('SILENT')) continue
      rulings.push(m[3].includes('FAULT')
        ? { d: Number(m[1]), ruling: 'real_fault', severity: 'high', underpays: 'every casual working a long day', explanation: 'the clause says 11.5', correctedFields: { value: 11.5 } }
        : { d: Number(m[1]), ruling: 'reader_error', explanation: 'readers misread' })
    }
    return { rulings }
  }
  if (label.startsWith('refute:')) {
    if (prompt.includes('SILENT')) return null
    return prompt.includes('FAULT') ? { isDefect: true, confidence: 'high', explanation: 'the clause says 11.5', correctedFields: { value: 11.5 } }
      : { isDefect: false, confidence: 'low', explanation: 'readers misread' }
  }
  const verdictFor = (id, text) => id === 'choice-meal'
    ? (text.includes('CUSTOMER CHOICES') ? { verdict: 'customer_choice', severity: 'none', explanation: 'recorded choice' }
       : { verdict: 'engine_defect', severity: 'underpays', explanation: 'looks short' })
    : { verdict: 'engine_correct', severity: 'none', explanation: 'fine' }
  if (label.startsWith('derive:batch')) {
    return { answers: [...prompt.matchAll(/^\[\d+\] ([a-z-]+):/gm)].map((m) => ({ id: m[1], expectedOutcome: 'priced', expected: [], mustAlsoApply: [], confidence: 'high', reasoning: 'r' })) }
  }
  if (label.startsWith('derive:')) return { expectedOutcome: 'priced', expected: [], mustAlsoApply: [], confidence: 'high', reasoning: 'r' }
  if (label.startsWith('adjudicate:batch')) {
    const parts = prompt.split(/^(?=\[\d+\] [a-z-]+:)/m).slice(1)
    return { rulings: parts.map((p) => { const id = p.match(/^\[\d+\] ([a-z-]+):/)[1]; return { id, ...verdictFor(id, p) } }) }
  }
  if (label.startsWith('adjudicate:')) return verdictFor(label.split(':')[1], prompt)
  if (label.startsWith('triage:')) return { clauses: [{ clause: '1', value: 'not_applicable', quote: 'q', detail: 'd' }], sharedCodeDefects: ['same fault', 'same fault '] }
  if (label.startsWith('audit:')) return { clauses: [{ clause: '1', category: 'tested', evidence: 'e' }] }
  if (label === 'synthesize') return { counts: {}, defects: [], test_plan: [] }
  return null
}
const parallel = (fns) => Promise.all(fns.map((f) => f().catch(() => null)))
const pipeline = (items, ...stages) => Promise.all(items.map(async (it) => {
  let v = it
  for (const s of stages) { try { v = await s(v) } catch (e) { return null } }
  return v
}))
module.exports = { agent, parallel, pipeline, calls }
''' % json.dumps(ANSWERS)
open(os.path.join(TMP, "stub.js"), "w").write(STUB)
HARNESS = r'''
const fs = require('node:fs')
const stub = require(process.argv[3])
const src = fs.readFileSync(process.argv[2], 'utf8').replace(/^export const meta/m, 'const meta')
const AsyncFunction = Object.getPrototypeOf(async function () {}).constructor
const logs = []
new AsyncFunction('agent', 'parallel', 'pipeline', 'log', 'phase', src)(stub.agent, stub.parallel, stub.pipeline, (m) => logs.push(m), () => {})
  .then((out) => console.log(JSON.stringify({ out, logs, calls: stub.calls })))
  .catch((e) => { console.error(e.stack); process.exit(1) })
'''
open(os.path.join(TMP, "harness.js"), "w").write(HARNESS)


def run(args, **env):
    e = dict(os.environ, AWARD_SVC=SVC, **env)
    r = subprocess.run(args, capture_output=True, text=True, env=e, cwd=SVC)
    return r.returncode, r.stdout + r.stderr


def make_run(workflow, args_obj, *extra):
    p = os.path.join(AW, "%s-args.json" % workflow)
    json.dump(args_obj, open(p, "w"))
    code, out = run([os.path.join(BIN, "af-award-run-file"), workflow, p] + list(extra))
    line = [l for l in out.splitlines() if l.startswith("RUN FILE ")]
    return code, out, (line[0][9:] if line else None)


def execute(run_js):
    r = subprocess.run(["node", os.path.join(TMP, "harness.js"), run_js, os.path.join(TMP, "stub.js")],
                       capture_output=True, text=True)
    if r.returncode:
        return None, r.stderr
    return json.loads(r.stdout), r.stdout


# ---------- af-award-run-file ----------
code, out, first = make_run("award-verify", {"award": "MA000099", "rows": rows}, "--set", "mode=each")
check("run file: written into runs/award-verify-1", code == 0 and first and first.endswith("runs/award-verify-1/run.js"), out)
src = open(first).read() if first else ""
check("run file: the args are inside it", "let A = args || {}" not in src and '"mode": "each"' in src and "T2 FAULT" in src, src[:300])
check("run file: the service is filled in", '"service": "%s"' % SVC in src, out)
code, out, second = make_run("award-verify", {"award": "MA000099", "rows": rows}, "--set", "mode=batched", "--set", "batches=2")
check("run file: a second run gets a new folder, the first is kept",
      second and second.endswith("award-verify-2/run.js") and os.path.exists(first) and '"mode": "each"' in open(first).read(), out)
check("run file: a whole number is a number", second and '"batches": 2' in open(second).read(), out)
grp = os.path.join(AW, "clause-audit")
os.makedirs(grp, exist_ok=True)
json.dump({"x": 1}, open(os.path.join(grp, "g1.json"), "w"))
code, out, audit = make_run("award-clause-audit", {"award": "MA000099", "service": SVC, "suites": os.path.join(grp, "suites.tsv"),
                                                   "groups": [{"sections": ["1"], "clauses": ["1"], "file": os.path.join(grp, "g1.json")}],
                                                   "appDoes": ["pays out untaken time off from its own time-off bank"]}, "--copy", grp)
folder = os.path.dirname(audit) if audit else ""
check("run file: --copy keeps the group files and points at the copies",
      audit and os.path.exists(os.path.join(folder, "g1.json")) and os.path.join(folder, "g1.json") in open(audit).read()
      and os.path.join(grp, "g1.json") not in open(audit).read(), out)
bad = os.path.join(AW, "bad.json")
json.dump([1, 2], open(bad, "w"))
code, out = run([os.path.join(BIN, "af-award-run-file"), "award-verify", bad])
check("run file: args that are not an object are refused", code == 3 and "not a JSON object" in out, out)
code, out = run([os.path.join(BIN, "af-award-run-file"), "no-such-workflow", bad])
check("run file: an unknown workflow is refused", code == 2, out)

# ---------- award-verify.js, both modes ----------
for mode, path in (("each", first), ("batched", second)):
    res, raw = execute(path) if path else (None, "no run file")
    if not res:
        check("verify %s: runs" % mode, False, raw)
        continue
    o = res["out"]
    check("verify %s: ran in that mode" % mode, o["mode"] == mode, o.get("mode"))
    check("verify %s: one row agreed outright" % mode, o["clean"] == 1, o["clean"])
    check("verify %s: internal fields are listed apart, not disputed" % mode,
          sorted(x["clause"] for x in o["internalOnly"]) == ["3.1", "4.1"]
          and {d["field"] for x in o["internalOnly"] for d in x["diffs"]} == {"window_days", "priority"}, o["internalOnly"])
    check("verify %s: the real fault is a defect" % mode,
          [d["clause"] for d in o["defects"]] == ["2.1"] and o["defects"][0]["confidence"] == "high", o["defects"])
    check("verify %s: a dispute with no ruling is unresolved, not cleared" % mode,
          [u["clause"] for u in o["unresolved"]] == ["5.1"] and not o["cleared"], o)
    check("verify %s: a clause text with no answer is skipped" % mode, [s["clause"] for s in o["skipped"]] == ["6.1"], o["skipped"])
    check("verify %s: found and real for the record" % mode, o["found"] == 2 and o["real"] == 1, (o["found"], o["real"]))
    sent = [c for c in res["calls"] if c["label"].startswith(("refute:", "skeptic:"))]
    check("verify %s: no skeptic is spent on internal fields" % mode,
          sent and not any("T3 internal" in c["prompt"] or "T4 internal" in c["prompt"] for c in sent), [c["label"] for c in sent])
    if mode == "batched":
        readers = [c for c in res["calls"] if c["label"].startswith("read:batch")]
        check("verify batched: two readers per file and one skeptic", len(readers) == 4 and len(sent) == 1,
              [c["label"] for c in res["calls"]])
        check("verify batched: readers never see a shipped row",
              not any('"window_days"' in c["prompt"] or "SHIPPED" in c["prompt"] for c in readers), "")
        check("verify batched: the skeptic is told where the code is", SVC in sent[0]["prompt"], "")
        check("verify batched: the fault says who it underpays", "casual" in (o["defects"][0].get("underpays") or ""), o["defects"])
        check("verify batched: reader answers are returned for a later diff", len(o["readerAnswers"] or []) == 4, o.get("readerAnswers"))
        json.dump(o, open(os.path.join(AW, "verify-result.json"), "w"))
    else:
        check("verify each: one skeptic per legal dispute", len(sent) == 2, [c["label"] for c in sent])

vsrc = open(os.path.join(ROOT, "workflow-scripts", "award-verify.js")).read()
check("verify: Hospitality's roster kinds are in the readers' list",
      all("'%s'" % k in vsrc.split("const ROSTER_KIND_NOTES")[0] and "%s:" % k in vsrc for k in ("elective_meal_break", "no_shiftwork", "remote_catering_cycle_hours")), "")

# ---------- af-award-verify-batch ----------
json.dump({"award": "MA000099", "rows": rows}, open(os.path.join(AW, "verify-args.json"), "w"))
code, out = run([os.path.join(BIN, "af-award-verify-batch"), "split", "MA000099", "2"])
blind = [json.load(open(os.path.join(AW, "verify-blind-%d.json" % i))) for i in (1, 2)] if code == 0 else []
check("batch split: two blind files, every clause text once", code == 0 and sorted(c["g"] for b in blind for c in b["clauses"]) == [1, 2, 3, 4, 5, 6], out)
check("batch split: no shipped row in a blind file", blind and not any("predicate" in json.dumps(b) or "window_days\": 7" in json.dumps(b) for b in blind), "")
code, out = run([os.path.join(BIN, "af-award-verify-batch"), "diff", "MA000099", os.path.join(AW, "verify-result.json")])
check("batch diff: sorts the saved answers as the workflow did",
      code == 3 and "clean 1, internal fields only 2, in dispute 2 (2 distinct), no answer 1" in out, out)

# ---------- award-scenarios.js ----------
code, out, scen = make_run("award-scenarios", {"award": "MA000099", "scenarios": SCEN, "choices": CHOICES}, "--set", "mode=batched")
res, raw = execute(scen) if scen else (None, out)
if res:
    o = res["out"]
    check("scenarios batched: ran in that mode", o["mode"] == "batched", o["mode"])
    check("scenarios: a recorded choice is not a defect", [x["id"] for x in o["customerChoice"]] == ["choice-meal"] and not o["defects"], o)
    check("scenarios: a record whose lines do not make its total is listed first",
          len(o["incompleteRecords"]) == 1 and "short-record" in o["incompleteRecords"][0]
          and o["report"].index("short-record") < o["report"].index("### Engine defects"), o["incompleteRecords"])
    adj = [c for c in res["calls"] if c["label"].startswith("adjudicate:")]
    check("scenarios batched: one adjudicator, given the choices", len(adj) == 1 and "late meal payment" in adj[0]["prompt"], [c["label"] for c in res["calls"]])
else:
    check("scenarios batched: runs", False, raw)
code, out, scen1 = make_run("award-scenarios", {"award": "MA000099", "scenarios": SCEN}, "--set", "mode=each")
res, raw = execute(scen1) if scen1 else (None, out)
check("scenarios each: without the choices the same scenario reads as a defect",
      res and [x["id"] for x in res["out"]["defects"]] == ["choice-meal"] and len([c for c in res["calls"] if c["label"].startswith("adjudicate:")]) == 3, raw)

# ---------- award-map-clauses.js and award-clause-audit.js ----------
code, out, tri = make_run("award-map-clauses", {"award": "MA000099", "service": SVC, "ruleTables": "r", "textFile": "t", "shapeFile": "s",
                                                "nearest": {"award": "MA000119", "files": ["src/awards/MA000119/rules.sql"]},
                                                "families": [{"name": "cl 1", "clauses": ["1"]}]})
res, raw = execute(tri) if tri else (None, out)
check("triage: the nearest award and its files reach the agent",
      res and "NEAREST MAPPED AWARD is MA000119" in res["calls"][0]["prompt"] and "src/awards/MA000119/rules.sql" in res["calls"][0]["prompt"], raw)
check("triage: an exact repeat defect is listed once", res and res["out"]["sharedCodeDefects"] == ["same fault"], res and res["out"]["sharedCodeDefects"])
res, raw = execute(audit) if audit else (None, "no run file")
check("clause audit: what the app does reaches the auditor",
      res and "time-off bank" in [c for c in res["calls"] if c["label"].startswith("audit:")][0]["prompt"], raw)

print("%d checks, %d failed" % (COUNT[0], len(FAILED)))
sys.exit(1 if FAILED else 0)
