# Side-Effects Review — A looked-up report says which version fixed it

**Version / slug:** `group-feedback-fixed-in-version`

**Change class:** capability — ladder: not applicable: this read-only answer shows what installed release notes already state and adds no rollout switch

1. **Harm:** a person who looks up a report that is fixed and running on their machine is told "No fix is confirmed". Measured on 24 December 2026: fb-135e3043-add was filed on 1.3.1944 and fixed in 1.3.1952, and the machine that was checked runs 1.3.2471.
2. **Smallest change:** one small module that reads the release notes inside the installed package, one comparison in the receipt, and one call in the existing route.
3. **Left out:** a fix that is published but not installed here; finding fixes from commits, pull requests or the wording of notes; a check that asks authors for the line.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| The receipt names the version of a declared fix and whether this machine runs it | group-feedback-fixed-in-version.md | upgrades/side-effects/feedback-fixed-in-version.eli16.md |

## Decision points

One is changed: which state the `fix` answer has. It comes from an exact line in an installed release note and from three version numbers: filed, fixed, running. Nothing is judged by wording.

- **Which setting removes it?** None is needed; a revert does.

## Side-effects questions

1. **Over-block:** nothing is refused. A missing or misspelt line leaves the answer at "not confirmed", as today.
2. **Under-block:** a line that names a wrong but real number would call that other report fixed, if it was filed before that version. The code cannot detect this; the reader of the release note must. A fix that is taken back later still reads as fixed until a newer note declares it again. A report filed on the fixed version or later is never called fixed, so the same problem seen again stays open.
3. **Level of abstraction:** the comparison sits beside the other two answers of the receipt; reading the notes is a module of its own.
4. **Signal vs authority:** the answer informs a person. Nothing is closed, sent or decided by it. See docs/signal-vs-authority.md.
5. **Interactions:** the notes are read once for each installed version, 16 files at a time and without blocking the server. Measured on 24 December 2026 with the 2,673 version notes of one installed package: 239 ms. After an update on disk the next lookup reads them again. If they cannot be read, no fix is claimed, the server's log says so, and the next lookup tries again.
6. **External surfaces:** the existing route gives two more values for `fix`. No new route, no new field.
7. **Multi-machine posture:** machine-local by design: the answer is about the version installed and running on the machine that is asked.
8. **Rollback cost:** revert the commit. Nothing is stored.

## Framework generality

The route, the page and the awareness entry are the same for claude-code, codex-cli and gemini-cli sessions.

## Self-action

unbounded-self-action: no timer, retry, job or message is added. One lookup makes at most one reading of the notes.

## The four older fixes

They were released before the line existed, so they are listed in the source. All 14 received reports of one agent that any release note names were read beside their notes on 24 December 2026. Each of the four still counts only if the installed note of that version names the number:

- fb-6a8328a1-e98 in 1.3.1950: a promise that could not be closed even with its origin named.
- fb-6b354765-24a in 1.3.1951: a slow start was cut off after 60 seconds. The repair is in the supervisor that is installed today.
- fb-135e3043-add in 1.3.1952: the lead did not stay. The repair works on a development agent and is switched off elsewhere; the only agent that holds this report is one.
- fb-962cbcf0-0ae in 1.3.1952: updates were built for the wrong Node. The reported machine still has the other Node first on its path, and has taken updates since.

The other ten are not listed, because the note repairs a part, the repair is switched off, or nothing shows that the fault is gone. Two of them were taken out in the review. For fb-abe77867-a57 the note says "Fixes", but on the same day the machine it is about was still missing from the reported view, for a second cause. fb-843b9795-666 also asks that a failed update no longer hold up the test line, and that part is still open.

**The rule this shows:** a note may carry the line only when what the report describes is gone in use, not when one of its causes is repaired, and not when the repair is switched off for the agent that filed it. The awareness entry says so to every agent.

## Tests

- Without the change but with the new tests: on 25 December 2026, joined with main, exactly the 5 new or changed cases in the two existing test files fail, and the test file of the new module cannot load (receipt scr-js814red7-e791e7d2).
- With the change: on 25 December 2026, joined with main, 1489 of 1489 unit, 120 of 120 integration and 71 of 71 e2e cases pass in 78 files, none skipped (receipt scr-js814fix7-aa9818b7).
- Lint with the type check of the whole program: green on 24 December 2026.

## 6b. Operator-surface quality

No control is added or moved. The last line of the existing sheet says more when there is evidence.

## 6c. Delight the user

Before, the last line said "No fix is confirmed" also for a report whose fix was running. After, it names the version of the fix, says that this comes from the release note, and names the version that runs, or says that the fix is not active yet and starts when Instar next restarts. The Mac, iPhone and Android apps embed or link this page; their own screens do not change.

All pictures show the console's own page in Chromium, 390 by 844, for the same report, on 24 December 2026. A small fixture server answered with invented numbers for the section. The words of the receipt come from the program's own module before and after this change, fed with the number, version and date of the example report. They are not pictures of a live dashboard.

- Before: upgrades/side-effects/shots/feedback-fixed-in-version/before-390.png
- After: upgrades/side-effects/shots/feedback-fixed-in-version/fixed-here-390.png
- Before: upgrades/side-effects/shots/feedback-fixed-in-version/before-390.png
- After: upgrades/side-effects/shots/feedback-fixed-in-version/restart-needed-390.png

Open them from here: [before](shots/feedback-fixed-in-version/before-390.png), [fixed here](shots/feedback-fixed-in-version/fixed-here-390.png), [starts with the next restart](shots/feedback-fixed-in-version/restart-needed-390.png).

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. A person or agent starts one read; no action is added.

## Seen before

- **Searched:** the feedback modules, the release-note scripts and all version notes, on 24 December 2026.
- **Found:** no note holds the exact line, and nothing links a report to an installed version.
- **Differs:** this change adds that link and uses it only for the answer of a lookup.

## Constitution check

Three completed runs, 24 and 25 December 2026, 112 standards. The first named three points. One led to a change: the receipt said "Fixed" as if the program had checked it, and now names the release note as its source. The run on the final text, on the new base, names three points, answered here; the first came twice, once as state and once as evidence.

- **A release-note line is not the state itself.** That is right, and the receipt says no more than that. The program cannot replay a reported failure when somebody looks a number up. What it does compare itself is the installed and the running version. The person who writes the line must have seen that the reported failure is gone; the awareness entry says so, and the reader of the note checks it.
- **Why no step-by-step rollout?** The change adds no switch and starts nothing by itself. It adds words to a read-only answer that exists since the change before it, and says "not confirmed" wherever the evidence is missing.
- **Is the limit of 16 files at a time needed?** It refuses nothing and is no judgment: every note is read, only not all at once. One by one took 0.3 to 1.0 seconds, 16 at a time 0.1. All at once saves a few hundredths more and opens thousands of files together.

The pictures cannot be read by the check and were left out of its input.

## Second-pass review

**simplestRobustRoute** Outcome: a person sees that their report is fixed on their machine. The installed notes are the one source that needs no network and always matches the installed code. Nothing here can stop or delay other work.

**Reviewer:** Ladder Operations, who did not write this change, read all seven files and passed the code at head b6ac810c and the record on 24 December 2026. It had two entries of the hand-checked list taken out, because a part of what those reports describe is still there.

**Pictures reviewed:** a separate reader, who did not write this change, looked only at the pictures upgrades/side-effects/shots/feedback-fixed-in-version/before-390.png, upgrades/side-effects/shots/feedback-fixed-in-version/fixed-here-390.png and upgrades/side-effects/shots/feedback-fixed-in-version/restart-needed-390.png on 24 December 2026: CONCUR on all. At the first reading it objected to the restart picture, because the line opened with "Fixed" and did not say what restarts; the line now opens with "Not active here yet" and names Instar. After the last change of words it read both new pictures again. Left as polish: "Version" could be called "Reported on", the fix line could stand first, and the restart sentence could do without its bracket.
