#!/usr/bin/env python3
"""Check that every agent a saved workflow starts names its model.

A saved workflow's agents do not pass through the spawn hook, so this is the check.

    python3 evals/checks/workflow-models.py [FILE.js ...]     (default: workflow-scripts/*.js)
    python3 evals/checks/workflow-models.py --self-test

It reads each script the way JavaScript does: strings, template strings (with code inside
${ }), regular expressions, line and block comments are understood, so `agent(s)` in a log
message is not a call. For every real call to agent( it takes the argument list with
balanced brackets and needs the second argument to be an object with a top-level `model:`
or `agentType:` key.

Output: `ok   <file>:<line>` or `FAIL <file>:<line> <no options|no model|CANNOT TELL>`,
then a count. Exit 1 on any FAIL. A normal run does the self-test first.
"""
import glob
import os
import re
import sys

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..")
REGEX_AFTER = set("(,=:[!&|?{};+-*%<>~^")
REGEX_WORDS = ("return", "typeof", "case", "in", "of", "delete", "void", "throw", "await", "yield")


def code_mask(src):
    """A list of booleans: True where the character is real code (not a string, template
    text, regular expression or comment)."""
    n = len(src)
    mask = [False] * n
    stack = [["code", 0]]  # ["code", brace depth] or ["tpl"]
    prev = ""      # last significant code character
    prev_word = ""  # last identifier in code, to tell `return /x/` from `a / b`
    i = 0
    while i < n:
        c = src[i]
        top = stack[-1]
        if top[0] == "tpl":
            if c == "\\":
                i += 2
            elif c == "`":
                stack.pop()
                prev, prev_word = ")", ""
                i += 1
            elif c == "$" and src[i + 1:i + 2] == "{":
                stack.append(["code", 0])
                prev, prev_word = "{", ""
                i += 2
            else:
                i += 1
            continue
        nxt = src[i + 1:i + 2]
        if c == "/" and nxt == "/":
            j = src.find("\n", i)
            i = n if j < 0 else j
            continue
        if c == "/" and nxt == "*":
            j = src.find("*/", i + 2)
            i = n if j < 0 else j + 2
            continue
        if c in "'\"":
            i += 1
            while i < n and src[i] != c and src[i] != "\n":
                i += 2 if src[i] == "\\" else 1
            i += 1
            prev, prev_word = ")", ""
            continue
        if c == "`":
            stack.append(["tpl"])
            i += 1
            continue
        if c == "/" and (prev == "" or prev in REGEX_AFTER or prev_word in REGEX_WORDS):
            i += 1
            in_class = False
            while i < n and src[i] != "\n":
                if src[i] == "\\":
                    i += 2
                    continue
                if src[i] == "[":
                    in_class = True
                elif src[i] == "]":
                    in_class = False
                elif src[i] == "/" and not in_class:
                    break
                i += 1
            i += 1
            while i < n and (src[i].isalpha()):
                i += 1
            prev, prev_word = ")", ""
            continue
        if c == "{":
            top[1] += 1
        elif c == "}":
            if top[1] == 0 and len(stack) > 1:
                stack.pop()  # end of ${ }, back into the template text
                i += 1
                continue
            top[1] = max(0, top[1] - 1)
        mask[i] = True
        if not c.isspace():
            if c.isalnum() or c in "_$":
                m = re.compile(r"[A-Za-z0-9_$]+").match(src, i)
                prev_word = m.group(0)
                for k in range(i, m.end()):
                    mask[k] = True
                prev = "a"
                i = m.end()
                continue
            prev, prev_word = c, ""
        i += 1
    return mask


def match_close(src, mask, i):
    """Index of the bracket that closes the one at i, or -1."""
    depth = 0
    for j in range(i, len(src)):
        if not mask[j]:
            continue
        if src[j] in "([{":
            depth += 1
        elif src[j] in ")]}":
            depth -= 1
            if depth == 0:
                return j
    return -1


def split_top(src, mask, start, end):
    """Split src[start:end] on commas that sit at bracket depth 0 in code."""
    parts, depth, last = [], 0, start
    for j in range(start, end):
        if not mask[j]:
            continue
        ch = src[j]
        if ch in "([{":
            depth += 1
        elif ch in ")]}":
            depth -= 1
        elif ch == "," and depth == 0:
            parts.append((last, j))
            last = j + 1
    parts.append((last, end))
    return [(a, b) for a, b in parts if src[a:b].strip() or any(mask[a:b])]


def first_code(src, mask, a, b):
    """Index of the first code character in [a, b) that is not whitespace, or -1."""
    for j in range(a, b):
        if mask[j] and not src[j].isspace():
            return j
    return -1


def judge(src, mask, call_open):
    """Return None when the call is fine, else the reason it is not."""
    close = match_close(src, mask, call_open)
    if close < 0:
        return "CANNOT TELL"
    args = split_top(src, mask, call_open + 1, close)
    if len(args) < 2:
        return "no options"
    a, b = args[1]
    start = first_code(src, mask, a, b)
    if start < 0 or src[start] != "{":
        return "CANNOT TELL"
    end = match_close(src, mask, start)
    if end < 0 or first_code(src, mask, end + 1, b) >= 0:
        return "CANNOT TELL"  # something after the object, such as `{...} || x`
    spread = False
    for pa, pb in split_top(src, mask, start + 1, end):
        k = first_code(src, mask, pa, pb)
        q = next((j for j in range(pa, pb) if not src[j].isspace()), -1)
        if q >= 0 and src[q] in "'\"" and (k < 0 or q < k):
            k = q  # a quoted key: the quote itself is not code, the key is
        if k < 0:
            continue
        text = src[k:pb]
        if text.startswith("..."):
            spread = True
            continue
        if re.match(r"""^['"]?(model|agentType)['"]?\s*(:|$)""", text.strip()):
            return None
    return "CANNOT TELL" if spread else "no model"


def find_calls(src):
    """Yield (offset of the opening bracket, line number) for each real call to agent(."""
    mask = code_mask(src)
    for m in re.finditer(r"agent\s*\(", src):
        s = m.start()
        if not mask[s]:
            continue
        if s > 0 and (src[s - 1].isalnum() or src[s - 1] in "_$"):
            continue
        if re.search(r"function\s+$", src[max(0, s - 12):s]):
            continue
        yield mask, m.end() - 1, src.count("\n", 0, s) + 1


def check_source(src):
    """Return a list of (line, verdict) where verdict is None for a pass."""
    out = []
    for mask, opener, line in find_calls(src):
        out.append((line, judge(src, mask, opener)))
    return out


SAMPLES = [
    ("a call with a model passes", "const x = await agent(`hi`, { label: 'a', model: 'sonnet' })\n", [None]),
    ("a call with no model fails", "const x = await agent(`hi`, { label: 'a', phase: 'p' })\n", ["no model"]),
    ("a call with no options fails", "const x = await agent(`hi`)\n", ["no options"]),
    ("agentType passes", "agent('x', { agentType: 'autofeature:planner' })\n", [None]),
    ("options held in a variable cannot be told", "agent('x', opts)\n", ["CANNOT TELL"]),
    ("a spread with no model beside it cannot be told", "agent('x', { ...base, label: 'a' })\n", ["CANNOT TELL"]),
    ("a spread with a model beside it passes", "agent('x', { ...base, model: 'opus' })\n", [None]),
    ("agent(s) inside a template string is ignored", "log(`${n} verification agent(s) failed`)\n", []),
    ("agent( inside a string is ignored", "const s = 'call agent(x, {}) later'\n", []),
    ("agent( inside comments is ignored", "// agent('x')\n/* agent('y') */\nconst a = 1\n", []),
    ("model written only inside the prompt text does not count",
     "agent(`use model: 'opus' here`, { label: 'a' })\n", ["no model"]),
    ("model only in a nested object does not count",
     "agent('x', { label: 'a', schema: { model: 'x' } })\n", ["no model"]),
    ("a multi-line call with a nested object and a template prompt is read correctly",
     "const r = await parallel(gs.map(g => () =>\n  agent(\n    `Read ${g.files.map(f => `- ${f.path}${f.r ? ` (${f.r})` : ''}`).join('\\n')}\n"
     "needs a ) and a } and a ' in the text`,\n    { label: `a:${g.name}`, schema: { type: 'object', props: { x: 1 } }, model: 'sonnet' }\n  )\n))\n", [None]),
    ("the same shape with the model missing fails",
     "const r = await parallel(gs.map(g => () =>\n  agent(\n    `Read ${g.files.map(f => `- ${f.path}`).join('\\n')} ) } '`,\n"
     "    { label: `a:${g.name}`, schema: { type: 'object', props: { x: 1 } } }\n  )\n))\n", ["no model"]),
    ("a regular expression holding a quote does not break the reading",
     "const q = /['\"`]/g\nagent('x', { model: 'sonnet' })\n", [None]),
    ("a call after a block comment with a quote in it is found",
     "/* it's here */\nagent('x', { label: 'a' })\n", ["no model"]),
    ("two calls in one file are judged separately",
     "agent('a', { model: 'opus' })\nagent('b', { label: 'x' })\n", [None, "no model"]),
    ("a call inside ${ } in a template is a real call",
     "const s = `x ${await agent('a', { label: 'q' })} y`\n", ["no model"]),
    ("function agent( is a definition, not a call", "function agent(p, o) { return 1 }\n", []),
    ("quoted key 'model' passes", "agent('x', { 'model': 'sonnet' })\n", [None]),
]


def self_test():
    bad = 0
    for name, src, want in SAMPLES:
        got = [v for _, v in check_source(src)]
        if got == want:
            print("ok   self-test: " + name)
        else:
            bad += 1
            print("FAIL self-test: %s (wanted %s, got %s)" % (name, want, got))
    line = [l for l, _ in check_source("a\n\nagent('x', { model: 'm' })\n")]
    if line == [3]:
        print("ok   self-test: line numbers are right")
    else:
        bad += 1
        print("FAIL self-test: line numbers (got %s)" % line)
    return bad


def main(argv):
    if argv == ["--self-test"]:
        bad = self_test()
        print("self-test: %d failed" % bad)
        return 1 if bad else 0
    bad = self_test()
    if bad:
        print("self-test failed, not checking the scripts")
        return 1
    files = argv or sorted(glob.glob(os.path.join(ROOT, "workflow-scripts", "*.js")))
    total = fails = 0
    for path in files:
        with open(path, encoding="utf-8") as fh:
            src = fh.read()
        shown = os.path.relpath(path) if not os.path.isabs(path) else os.path.relpath(path, os.path.join(ROOT))
        for line, verdict in check_source(src):
            total += 1
            if verdict is None:
                print("ok   %s:%d" % (shown, line))
            else:
                fails += 1
                print("FAIL %s:%d %s" % (shown, line, verdict))
    print("%d calls, %d failed" % (total, fails))
    return 1 if fails else 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
