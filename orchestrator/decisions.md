---
status: CUSTOM
purpose: What a run settles by itself, what it asks, and how it asks. Every command follows this.
---

# Decisions

A question costs the user a trip back to the screen. Most of the ones a run used to ask had the same
answer every time. This file says which questions are left, and what happens to the rest.

## 1. Always asked, in every mode

- **Merging, deploying, releasing or uploading to a store.** Asked once, in one question that covers
  all of it (`skills/autofeature/steps/10-7-release.md`). No file and no mode waives it. An earlier
  yes was for that release, not for this one.
- **Spending money,** or going past a cap the user agreed (`run-limits.md` section 6).
- **Deleting** anything the run did not make.
- **Writing to production data, real customer data or somebody else's system,** and sending a message
  to a person.
- **Designs, when the user wants to see them first** (`designs: first` in the owner file, or the request says
  so): new screens are shown and approved before they are built (Step 5a3).
- **Two different features:** the request could mean either of two things that would be built differently, and
  nothing in the conversation or the code says which. A narrow and a wide version of one feature is not that.
- **A User Challenge:** doing it well means contradicting the request.
- **A stop** from `run-limits.md` or the Emergency Stops.

## 2. Everything else, in AUTOMATED mode

Take the option you would have marked "Recommended", write it down, and carry on.

- **Write it down** as one line under `### Assumptions` in the Feature Brief (or in the report, for a
  command that has no brief): what was open, what was chosen, what would change it.
- **A missing input is an assumption, not a stop.** A document nobody has, a rule nobody wrote, a
  number nobody gave: pick the most ordinary answer, build it so the answer is easy to change, and
  list it.
- **Between a narrow and a wide reading of what was asked, take the wide one.** Between what was asked
  and something extra, leave the extra out and name it at the end. Wide means the whole of the
  request. It never means a feature nobody mentioned.
- A step file that says "ask with `AskUserQuestion`" for something not in section 1 is talking about
  CHECKPOINT mode.

## 3. The whole list

When a command ends with a list of findings, the usual answer to "which ones?" is all of them.

**What to do after an audit**, first match wins:

1. The request says report only, audit only, or is a question ("is it any good?", "what is wrong
   with"), or came through the router as a question: **print the report and stop.** Offer nothing but
   one line saying how to have it fixed.
2. The request says to fix: fix everything found.
3. The owner file says `after-audit: fix`: fix everything found, without asking.
4. Otherwise ask one question, with **Fix everything found** first and marked recommended.

**Everything found** means every finding that code can fix, whatever its severity, in one run on one
branch, worst first. A finding that needs a product choice gets the recommended choice and a line
under Assumptions. A finding that code cannot fix (a contract, a paid service, a sign-in) goes under
"Left for you" in the report. Nothing found is dropped without being named.

## 4. How to ask

- One question that settles the matter, not a chain of them. Put the recommended option first and say
  what choosing it will do, in the user's words.
- Never ask for something the request, the conversation, the owner file, the project file or an
  earlier answer already says.
- Never ask the user to do something the run can do. A web console the user is signed in to can be
  driven. A command can be run. Hand over only what needs their password, their approval or their
  device, as numbered steps that match what is on their screen today.
- When a run is waiting, say the exact answer it needs, once. Carry on with whatever does not depend
  on it.
