# Side-Effects Review — Group: an answer, two records and a page line say what was left out

**Version / slug:** `group-four-places-say-what-was-left-out`

**Change class:** correction — corrects: observed: on 26 December 2026 a work instruction that was marked as a report by mistake waited until its tries ended, and the sender was not told that a report never starts a conversation; on 25 and 26 December 2026 the server's freeze record had no line for 4 of 35 calls that held it for 1.2 seconds or more; on 26 December 2026, on release 1.3.2645, the line at the top of the Work page read "Needs you · ? Nothing found so far" while some places could not be checked; on 18 December 2026 three sign-in repairs stopped for a step only a person can do, and their records hold no reason — surface: the answer an agent gets when its message waits for a conversation that is not running and the freeze lines in the log and on the health page and the line at the top of the dashboard pages that says what needs the person and the event of a stopped sign-in repair, which names the kind of stop

1. **Harm, one per member:** (1) An agent can mark a message as a report, so that it does not wake a closed conversation. On 26 December 2026 a work instruction carried that mark by mistake. It waited until its tries ended, and nothing told the sender why. (2) The server notes each moment in which it stood still for a second or more. On 25 and 26 December 2026 the record had no line for 4 of 35 calls that held the server for 1.2 seconds or more, among them one of 4.5 seconds. (3) When some places could not be checked and nothing was found in the others, the line at the top of the page said "Nothing found so far". It did not say that a check was missing. Seen on the installed page on 26 December 2026. (4) When a sign-in repair meets a page only a person can pass, it stops. Three such stops on 18 December 2026 left a record without a reason, so nobody could say later what had been in the way.
2. **Smallest change:** (1) The answer the sender already gets says one sentence more: reports do not request a start, and a request for work should leave the mark out. (2) One line: the reading of the measuring device waits until the running round of timers is over. (3) In that one case the line says "Some checks are incomplete", closed and open. One constant serves both places. (4) The kind of stop, which the browser step reports anyway, is written as the reason. The check that keeps free text out lets exactly these known kinds through, and two names about backup codes.
3. **Left out:** (1) Guessing from the text whether a message asks for work, more tries, and any new setting. (2) A second measure beside this one. The rhythm, the threshold and the limit of lines stay. (3) A complete zero, which stays hidden; a count above zero and its plus sign; the list that names the places that did not answer. (4) When a repair stops, tries again or gives up, every notice, and old records.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| The answer the sender already gets names the mark and how to send a request for work | group-four-places-say-what-was-left-out.md | upgrades/side-effects/four-places-say-what-was-left-out.eli16.md |
| The measuring device is read right after the round of timers, so a freeze that ended in it is entered first | group-four-places-say-what-was-left-out.md | upgrades/side-effects/four-places-say-what-was-left-out.eli16.md |
| When nothing was found and a place could not be checked, the line says so, closed and open | group-four-places-say-what-was-left-out.md | upgrades/side-effects/four-places-say-what-was-left-out.eli16.md |
| The kind of stop is written as the reason when the browser step names none | group-four-places-say-what-was-left-out.md | upgrades/side-effects/four-places-say-what-was-left-out.eli16.md |

The members share no file. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** each corrects one thing that was missing in the answer to a real message, measured on a running server, missing in a real record or seen on the installed page, and they are independent. One test run serves them, and each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; no member reads what another one writes.
- **Which setting removes it?** None is needed; a revert does.

## Side-effects questions

1. **Over-block:** nothing new is refused.
2. **Under-block:** A sender can still mark a request for work as a report; the answer now shows it. Two freezes within the same five seconds still count as one, as before. The closed line does not name the places that did not answer; the opened list does. The kind of stop says what the program took the page for, not what it proved. Entries written before stay without a reason.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** no member gains authority. See docs/signal-vs-authority.md.
5. **Interactions:** none between the members; they share no file. A session that started after the message was written is still refused as before, and that reason stays in front. A delivery notice stays silent. The load report of the machine reads the same device and may call a machine busy a little more often, when it is. The page shows what it has already read; it asks the server for nothing more. The three searches that read the reason match none of the newly written words, so they count as before.
6. **External surfaces:** one more sentence in the answer to the sender; the number of freezes shown rises by the missed ones; the Needs-you line at the top of the dashboard pages; the reason inside the repair record.
7. **Multi-machine posture:** machine-local by design: the computer that receives a message words the answer; each server measures its own main thread and keeps the record of its own sign-in repairs; the page shows what it has already read, to the same people as before.
8. **Rollback cost:** revert the commit, or one member's files. No migration; no stored form changes.

## Framework generality

The server words the answer to a message in the same way for a session on claude-code, codex-cli or gemini-cli; the server measures its own main thread, whatever engine a session runs on; a sign-in repair records its stop for the accounts of either engine; the page line runs in the browser of the person.

## Self-action

unbounded-self-action: no timer or job is added.

## Tests

- Three cases fail without the change, one unit case and two integration cases, all because the explanation is missing. With it, 14 unit, 33 integration and 7 end-to-end cases passed.
- A freeze entered late in the round of timers that reads the device is still recorded. The case fails without the change. With it, 372 unit, 16 integration and 9 end-to-end cases passed.
- Two new cases. One fails without the change: a zero with a missing place says so, open and closed. The other passes before and after: a complete zero stays hidden, and a count above zero keeps its words.
- Five of the 23 cases of the test file fail without the change, because the reason is missing or unclassified. With it, 451 unit, 81 integration and 26 end-to-end cases passed.

## 6b. Operator-surface quality

No new button. New are the words "Some checks are incomplete" on the page and one sentence in the answer to a message.

## 6c. Delight the user

An agent is told why its message did not start a conversation, the freeze record holds the freezes it missed, a stopped sign-in repair names its cause, and the line at the top of the page says that a check is missing.

Before: upgrades/side-effects/shots/the-needs-you-line-says-why-it-is-uncertain/before-closed-390.png
After: upgrades/side-effects/shots/the-needs-you-line-says-why-it-is-uncertain/after-closed-390.png
Before: upgrades/side-effects/shots/the-needs-you-line-says-why-it-is-uncertain/before-closed-1280.png
After: upgrades/side-effects/shots/the-needs-you-line-says-why-it-is-uncertain/after-closed-1280.png
Before: upgrades/side-effects/shots/the-needs-you-line-says-why-it-is-uncertain/before-open-390.png
After: upgrades/side-effects/shots/the-needs-you-line-says-why-it-is-uncertain/after-open-390.png
Before: upgrades/side-effects/shots/the-needs-you-line-says-why-it-is-uncertain/before-open-1280.png
After: upgrades/side-effects/shots/the-needs-you-line-says-why-it-is-uncertain/after-open-1280.png

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop, timer or retry. The reading of the measuring device keeps its rhythm; one reading at most is outstanding. A waiting message keeps its number of tries.

## Seen before

- **Searched:** see each member's section, by its author (2026-12-26).
- **Found:** see each member's section.
- **Differs:** each correction stands in the one place where the gap was.

## Constitution check

Checked for each change on 26 December 2026, every run completed; every point is answered in the member's record: completed runs for the message mark, 113 standards; the first named two omissions in the record, both were written in, and the runs after that had no finding, one run for the freeze record, 113 standards, two findings: one led to a changed sentence, one is answered with a count that is repeated on the next running version, one run for the Needs-you line, 113 standards, one possible point, answered in the record, two runs for the repair record, 113 standards each: the first named a real gap, the lost reasons about backup codes, and the code was changed; the second named two possible points, both answered in the record.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

**Pictures reviewed (One Decision Card, who built none of these changes, all eight opened):** upgrades/side-effects/shots/the-needs-you-line-says-why-it-is-uncertain/before-closed-390.png, upgrades/side-effects/shots/the-needs-you-line-says-why-it-is-uncertain/before-closed-1280.png, upgrades/side-effects/shots/the-needs-you-line-says-why-it-is-uncertain/before-open-390.png, upgrades/side-effects/shots/the-needs-you-line-says-why-it-is-uncertain/before-open-1280.png show the line and the opened title with "Nothing found so far" while two places are named as not checked; upgrades/side-effects/shots/the-needs-you-line-says-why-it-is-uncertain/after-closed-390.png, upgrades/side-effects/shots/the-needs-you-line-says-why-it-is-uncertain/after-closed-1280.png, upgrades/side-effects/shots/the-needs-you-line-says-why-it-is-uncertain/after-open-390.png, upgrades/side-effects/shots/the-needs-you-line-says-why-it-is-uncertain/after-open-1280.png show "Some checks are incomplete" in both, on one line with the arrow in view, and the two places named as before.

## Member: A message marked as a report says why it did not start a conversation

**Date:** 2026-12-26
**Author:** Instar Agent (Echo)
**Second-pass reviewer:** independent SMALL reviewer, concurred after contrasting holder tests were added

### Summary of the change

Tier 1, SMALL: three product lines in one file. Files: src/messaging/wakeForMessage.ts. A sender accidentally marked work as a report. The helper was corrected, but the returned delivery response still did not explain the report rule. The existing router now appends a factual explanation to its existing holder refusal. No start decision, delivery transition or retry rule changes. Final-test old-source red: unit 2/3 and integration 31/33, exactly three missing-explanation assertions, not setup failures. Fixed-source green: unit 3/3 and integration 33/33. Requested wiring green: unit 14/14, integration 33/33 and end-to-end 7/7, all zero failures and zero pending. The suites overlap; do not add their counts. Full verification remains the ordinary landing run; no deployment is claimed.

### Decision-point inventory

An existing report marker suppresses a start. That decision is unchanged. The new text is advice: reports do not request a conversation start; work requests should omit report:true. It does not promise delivery or imply this is the only refusal reason. A too-new holder keeps its original refusal.

### 1. Over-block

No new refusal or delay. Report, pause, stop, capacity and generation rules are unchanged. Running valid holders still receive reports normally.

### 1b. Simplest robust route

- Keep report suppression: existing protection against routine reports starting idle conversations, unchanged by the repair.
- Keep delivery-notice silence: avoids advice about a notice, even if it carries the report marker.
- Keep the existing refusal channel: one sentence, no extra notification or writer.
- Cut intent classifiers, priority exceptions, extra retries and new settings: they do not help explain the existing rule.

### 2. Under-block

A sender may still mislabel an instruction. The response now exposes the mistake instead of guessing intent or changing the message. Unknown targets are not holder-pending and get no report advice.

### 3. Side-effect cascade

No report starts or typing, no new wake record and no added retry. Existing retry/failure reporting may repeat the existing refusal plus its added sentence. There is no new notification stream.

### 4. Signal vs authority

Explanation only. No classifier, keyword list, LLM call or blocking authority. Independent review required the too-new-holder contrast; the source and tests preserve that refusal and add neutral advice.

### 5. Other work and joins

No route, server initialization, migration, package or shared test setup changes. Only the source above and two test files change. A clean source merge with the waiting messaging change and assigned base has been checked; repeat joins on the sealed head.

### 6. External surfaces

Before: the sender sees only that delivery lacks an eligible holder. After: that same reason plus `Reports do not request a conversation start.` No private task body or identity is included. No app page is changed. The correction lets the sender fix its marker without an unexplained wait.

### 7. Multi-machine and team posture

Receiver-local by design. Existing local/relay response transport carries the words, without peer reads, state replication or one-voice changes. The same sender and existing authorized message-store readers see it. No audience, team permission, sharing default or authority changes.

### 8. Rollback cost

Revert the split early return and tests. No migration, data rewrite or process/account action. The independent sender-helper correction remains in place.

### Constitutional assessment

A completed shared constitutional advisory returned zero possible findings after team visibility and an empty operator-question list were made explicit. Its pinned source is verified current against exact protected-main bytes; the purpose document retains its draft header. Independent review concurs with the separation of advice from authority and the absence of keyword intent decisions. This is an assessment, not test approval. Questions for the operator: none.

### Independent review

Code and tests passed independent reading. The reviewer kept report suppression, delivery-notice silence and the existing response channel, and cut classifiers, extra retries and policy exceptions. All booked red and green executions are recorded below. Sealed-package reading and the full landing run remain pending.

### Counted verification

Final red receipt scr-js1369-report-red-final-9d91ac3f: unit 2/3 and integration 31/33. All three failed assertions require the missing explanation, including the too-new-holder contrast. These are the exact final test files used by both green runs, with unchanged old source. Green receipt scr-js1369-report-green-32b487ad: unit 3/3, integration 33/33. Wiring receipt scr-js1369-report-green-wiring-111657c1: unit 14/14, integration 33/33, end-to-end 7/7. No failures or pending cases in either green receipt. Standard commit gate also passed all 58 lint steps, including TypeScript.

### Framework generality

The server words the answer; it is the same for a session on claude-code, codex-cli or gemini-cli.

### Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author. Its verdict on the sealed commit is given with the hand-in.

## Member: The record of moments when the server stood still misses fewer of them

Tier 1. Files: src/core/WriteAdmission.ts, tests/unit/event-loop-freeze-attribution.test.ts, upgrades/next/freeze-record-reads-late.md (release note).

- **Harm removed.** The record that is used to find what holds the server lost about one freeze in ten, a long one more easily than a short one.
- **Smallest change.** One line: the reading waits until the running round of timers is over.
- **Left out on purpose.** A second measure beside this one. The rhythm, the threshold and the limit of lines stay.

### Review

- **Over-block / under-block.** Nothing is refused or allowed by this value; whether a write is admitted does not read it.
- **Who reads the gauge.** The freeze lines and the health page; the record of a lost lease, as a note; and the machine's load report, which reads the 99th percentile and asks for several samples before it changes its verdict. All of them can now see a long freeze they missed before. The load report can therefore call a machine busy a little more often, when it is.
- **Piling up.** One reading at most is outstanding: a timer fires once in a round however late it is, and the reading follows in the same turn.
- **Shutdown.** A reading that comes after the stop finds no gauge and ends.
- **Signal and authority.** See docs/signal-vs-authority.md. A measurement, no decision.
- **Interactions.** What was running is taken in the same step as before, so the name still belongs to its freeze.
- **External surfaces.** The number of freezes shown rises by the missed ones.
- **Multi-machine posture.** Machine-local by design: each server measures its own thread.
- **Rollback.** Revert the commit. No stored form changes.

### Seen before

- **Searched:** the freeze record's history, its tests, and every reader of the gauge.
- **Found:** the record was extended several times to say what a freeze was made of.
- **Differs:** none of these looked at whether every freeze reaches the record.

### Constitution check

One run on the full text, 113 standards, two findings.

- **Verify the State, Not Its Symbol.** Right, and changed: the note called the record complete. One line stands for five seconds, so two freezes in one window still count as one.
- **Bug-Fix Evidence Bar.** The proof on the running server comes with its next version: the same count of slow calls without a freeze line, 4 of 35 before, is repeated there.

### Framework generality

The server measures its own main thread; nothing depends on the engine of a session (claude-code, codex-cli, gemini-cli).

### Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author. Its verdict on the sealed commit is given with the hand-in.

## Member: The Needs-you line says that some checks are incomplete

- **Harm:** when some places could not be checked and nothing was found in the others, the line at the top of the page reads "Needs you · ? Nothing found so far". It does not say that a check is missing, so it reads like "nothing there" with a riddle in front. Seen on the installed page, release 1.3.2645, on 26 December 2026.
- **Smallest change:** in that one case the line says "Some checks are incomplete", closed and open.
- **Left out on purpose:** a complete zero, which stays hidden; a count above zero and its "+"; the actions; the sentence in the opened list that names the places that did not answer.

### Summary of the change

needs-strip.js says "Some checks are incomplete" for a count of zero with a missing check, in the closed line and in the title. Tier 1, the lightest of the review levels: words in one place, undone by a revert.

### Decision-point inventory

None. The line tells; it decides nothing about a request.

### 1. Over-block

None. Nothing is hidden or refused.

### 2. Under-block

The closed line does not name the places; the opened list does.

### 3. Level-of-abstraction fit

Simplest sound route: the one place that words the line.

### Framework generality

No difference: the page is the same for an agent on any framework, claude-code, codex-cli or gemini-cli.

### 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The change to the project rows (1365) shares no file with this one; both orders work. The phone app draws its own line and is not changed here.

### 6. External surfaces

The Needs-you line at the top of the dashboard pages, closed and open. No route, request format or stored data changes.

### 6b. Operator-surface quality

No control is moved or added. The line stands where it stood. No raw values or ids are added. At 390 pixels nothing runs off the side.

### 6c. Delight the user

The line says what the question mark means.

1. Clear visual hierarchy: unchanged, one line.
2. One obvious next action: open the line to see which places did not answer.
3. Calm spacing and type: the style of the line as it was.
4. No internal ids or raw formatting: plain words.
5. Polish matched across surfaces: closed and open, phone and computer say the same.

The pictures show both versions with a made-up answer, at 390 and 1280 pixels wide in Chrome on 26 December 2026. They do not show a live dashboard or a physical phone. The other parts of the page got no data in this trial.

The closed line. Phone

- Before: upgrades/side-effects/shots/the-needs-you-line-says-why-it-is-uncertain/before-closed-390.png

![Before: The closed line. Phone](shots/the-needs-you-line-says-why-it-is-uncertain/before-closed-390.png)

- After: upgrades/side-effects/shots/the-needs-you-line-says-why-it-is-uncertain/after-closed-390.png

![After: The closed line. Phone](shots/the-needs-you-line-says-why-it-is-uncertain/after-closed-390.png)

The closed line. Computer

- Before: upgrades/side-effects/shots/the-needs-you-line-says-why-it-is-uncertain/before-closed-1280.png

![Before: The closed line. Computer](shots/the-needs-you-line-says-why-it-is-uncertain/before-closed-1280.png)

- After: upgrades/side-effects/shots/the-needs-you-line-says-why-it-is-uncertain/after-closed-1280.png

![After: The closed line. Computer](shots/the-needs-you-line-says-why-it-is-uncertain/after-closed-1280.png)

The opened list. Phone

- Before: upgrades/side-effects/shots/the-needs-you-line-says-why-it-is-uncertain/before-open-390.png

![Before: The opened list. Phone](shots/the-needs-you-line-says-why-it-is-uncertain/before-open-390.png)

- After: upgrades/side-effects/shots/the-needs-you-line-says-why-it-is-uncertain/after-open-390.png

![After: The opened list. Phone](shots/the-needs-you-line-says-why-it-is-uncertain/after-open-390.png)

The opened list. Computer

- Before: upgrades/side-effects/shots/the-needs-you-line-says-why-it-is-uncertain/before-open-1280.png

![Before: The opened list. Computer](shots/the-needs-you-line-says-why-it-is-uncertain/before-open-1280.png)

- After: upgrades/side-effects/shots/the-needs-you-line-says-why-it-is-uncertain/after-open-1280.png

![After: The opened list. Computer](shots/the-needs-you-line-says-why-it-is-uncertain/after-open-1280.png)

### 7. Multi-machine posture

No state. The page shows what it has already read. Who can see it: whoever saw the line before; it names no request, place or person when closed.

### 8. Rollback cost

Revert the commit. Nothing is stored.

### Conclusion

A line that is not sure now says why. The shipped page of both versions in Chrome on 26 December 2026, with a made-up answer: no request found, two places not checked. Before: "Nothing found so far", closed and open. After: "Some checks are incomplete" in both, and the opened list names the two places. At 390 pixels the closed line fits without being cut. The other parts of the page got no data in this trial, so they say that they could not be read.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. No request, timer or loop is added.

### Evidence pointers

tests/unit/console-front-doors.test.ts. The shipped page of both versions in Chrome on 26 December 2026, with a made-up answer: no request found, two places not checked. Before: "Nothing found so far", closed and open. After: "Some checks are incomplete" in both, and the opened list names the two places. At 390 pixels the closed line fits without being cut. The other parts of the page got no data in this trial, so they say that they could not be read.

### Seen before

- **Searched:** the line and its two callers, the tests, open pull requests and waiting changes.
- **Found:** the words stood in two places of one file; both now take them from one constant.
- **Differs:** the change to the project rows (1365) lies on the same page and shares no file with this one.

### Constitution check

One completed run on 26 December 2026, 113 standards, one possible point, answered here; the code stays.

- **Is a whole sentence too much for the first look?** The line keeps its form: a dotted circle as the sign for "not certain", the name of the line, and a few words. The words take the place of others of the same length and only say what the sign means. The places that did not answer stand behind a tap, as before.

### Second-pass review

**Reviewer:** Ladder Operations (non-author), code reading of e3cc7aa9 on 26 December 2026; the source, the cases and both phone pictures of the new state were read. Design Standards (non-author) looked at all eight pictures and approved them as shown. Claude Builder One wrote the code, the tests and this record.

**Verdict:** PASS on the code

1. One constant serves both places. A complete zero stays hidden, and counts keep their words.
2. No other test or page expects the old sentence.
3. Design Standards: "Needs you · ?" stays in front. The new words fit on the same line at both sizes with the arrow visible, and they explain why the count is unknown. The opened title matches, and both places that did not answer are named in full.

**Pictures reviewed (Design Standards, all eight; Ladder Operations, the new state at 390):** before-closed-390.png, after-closed-390.png, before-closed-1280.png, after-closed-1280.png, before-open-390.png, after-open-390.png, before-open-1280.png and after-open-1280.png.

Tier 1. Runtime file: dashboard/console/needs-strip.js. Test file: tests/unit/console-front-doors.test.ts.

- **Harm removed.** When some places could not be checked and nothing was found in the others, the line at the top of the page reads "Needs you · ? Nothing found so far". It does not say that a check is missing, so it reads like "nothing there" with a riddle in front. Seen on the installed page, release 1.3.2645, on 26 December 2026.
- **Smallest change.** In that one case the line says "Some checks are incomplete", closed and open.
- **Left out on purpose.** A complete zero, which stays hidden; a count above zero and its "+"; the actions; the sentence in the opened list that names the places that did not answer.
- **Over-block and under-block.** Over-block: none, nothing is hidden or refused. Under-block: the closed line does not name the places that did not answer; the opened list does.
- **Failure.** If the whole list cannot be read, the line says "Could not check what needs you", as before.
- **Does the server wait?** No. This runs in the browser.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** No state. The page shows what it has already read. Who can see it: whoever saw the line before; it names no request, place or person when closed.
- **External surfaces.** The Needs-you line at the top of the dashboard pages, closed and open. No route, request format or stored data changes.
- **Rollback.** Revert the commit. Nothing is stored.

### Seen before

- **Searched:** the line and its two callers, the tests, open pull requests and waiting changes.
- **Found:** the words stood in two places of one file; both now take them from one constant.
- **Differs:** the change to the project rows (1365) lies on the same page and shares no file with this one.

### Constitution check

One completed run on 26 December 2026, 113 standards, one possible point, answered here; the code stays.

- **Is a whole sentence too much for the first look?** The line keeps its form: a dotted circle as the sign for "not certain", the name of the line, and a few words. The words take the place of others of the same length and only say what the sign means. The places that did not answer stand behind a tap, as before.

### Framework generality

No difference: the page is the same for an agent on any framework, claude-code, codex-cli or gemini-cli.

## Member: A sign-in repair that stops writes down why it stopped

- **Harm:** When an account is signed out, the agent tries to repair the sign-in. If it meets a page that only a person can pass, it stops. Three such stops on 18 December 2026 left a record without a reason. Once the account had been signed in another way, nobody could say any more whether a human check, a code on a phone or a permission page had been in the way, so the real cause could not be counted.
- **Smallest change:** If the browser step names no reason, the kind of stop it reports anyway is written as the reason. The check that keeps free text out of the record also lets exactly these known kinds through, and the two reasons about backup codes that the program already names.
- **Left out on purpose:** When a repair stops, tries again or gives up does not change, and neither does any notice. No old record is rewritten and no field is added.

### Summary of the change

The orchestrator passes result.reason ?? result.failureClass for operator-only stops and refusals, as retry() already did. reloginReasonToken accepts a string that is exactly one of FAILURES, or exactly one of the two names for a backup code that was not used.

### Decision-point inventory

The two named reasons about backup codes were unknown to the check as well. They are now listed by their full names, so nothing else that begins the same way passes. The names stay as they are, so no other search counts them anew.

### 1. Over-block

Nothing is blocked. A reason that is no entry of the list and has no known beginning is still hidden as unclassified, also when it would be harmless.

### 2. Under-block

Entries written before this change stay without a reason.

### 3. Level-of-abstraction fit

Simplest sound route: The reason is added where the result of the browser step is turned into an event, and the check is corrected where it stands.

### Framework generality

A record that says something stopped also says why, in words the program itself chose and never in words from a page.

### 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

Three searches read the reason: for a missing browser seat, for the hard line of an agent and for a permission. None of the newly written words matches them, so they count as before.

### 6. External surfaces

Only the reason inside the repair record. No page, route, notice or setting.

### 7. Multi-machine posture

Each computer keeps the record of its own sign-in repairs, as before.

### 8. Rollback cost

Revert the commit. No migration or state repair.

### Conclusion

Stops, refusals and retries name their kind in the tests, also after the store is opened again. The first real stop after the installation is looked at once, and what its record says is written into the list of open looks. In the tests a stop at a human check, a refusal for a wrong account and a retry each write their own kind into the event; without the repair the first two write nothing and the third writes unclassified.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. No loop, no timer and no action.

### Evidence pointers

tests/unit/subscription-relogin-orchestrator.test.ts. In the tests a stop at a human check, a refusal for a wrong account and a retry each write their own kind into the event; without the repair the first two write nothing and the third writes unclassified.

### Seen before

- **Searched:** every place where the repair writes an event, and every reader of the reason.
- **Found:** retries already used the kind of failure as the reason, but the check for free text turned it into unclassified. Stops and refusals wrote nothing.
- **Changed:** both places in the existing way, and the one check.

### Constitution check

Two completed runs, 113 standards each. The first named a real gap, the lost reasons about backup codes, and the code was changed. The second named two possible points, answered here.

- **Verify the state, not its symbol:** right. A common beginning of a word does not prove that the program chose it. The check now holds the two full names, and a test shows that a similar name stays hidden.
- **Observation needs structure:** the look at the first real stop has an owner and a place: it stands in the written list of open looks after an installation, and its result is entered there.

### Second-pass review

**Reviewer:** Increasing Throughput, a separate session that gave the order and did not write the code. No Security Stalls read the code independently.

**Verdict:** PASS on the code, on 26 December 2026, by reading. The proof is the run named in this record, not this reading.

1. A reason the browser step names itself still goes first.
2. Of the new words only those exactly on the fixed list pass, and exactly two names about backup codes. Text from a page stays out, also when it begins with such a word.
3. The order asked for the first place only. That alone would have written unclassified, because the check knew other beginnings; so the check was corrected too.
4. Refusals had the same gap and are included.
5. The three searches that read the reason give the same answers as before.
6. The case after a sign-in elsewhere closes the store and opens it again, so it reads what was really written.
7. The two named reasons about backup codes were lost before and after the first version; listing the two full names keeps them, and a similar name stays hidden.
8. Limit: old entries stay empty.

Tier 1. Runtime file: src/core/SubscriptionReloginOrchestrator.ts, src/core/SubscriptionReloginStore.ts. Test file: tests/unit/subscription-relogin-orchestrator.test.ts.

- **Harm removed.** When an account is signed out, the agent tries to repair the sign-in. If it meets a page that only a person can pass, it stops. Three such stops on 18 December 2026 left a record without a reason. Once the account had been signed in another way, nobody could say any more whether a human check, a code on a phone or a permission page had been in the way, so the real cause could not be counted.
- **Smallest change.** If the browser step names no reason, the kind of stop it reports anyway is written as the reason. The check that keeps free text out of the record also lets exactly these known kinds through, and the two reasons about backup codes that the program already names.
- **Left out on purpose.** When a repair stops, tries again or gives up does not change, and neither does any notice. No old record is rewritten and no field is added.
- **Over-block and under-block.** Someone could read the kind of stop as proof of what the page showed. It is what the program took the page for.
- **Failure.** A kind that is not on the fixed list is written as unclassified, as before. Writing the event is the same single step.
- **Does the server wait?** Nobody waits. It is one comparison with a short list.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each computer keeps the record of its own sign-in repairs, as before.
- **External surfaces.** Only the reason inside the repair record. No page, route, notice or setting.
- **Rollback.** Revert the commit. No migration or state repair.

### Seen before

- **Searched:** every place where the repair writes an event, and every reader of the reason.
- **Found:** retries already used the kind of failure as the reason, but the check for free text turned it into unclassified. Stops and refusals wrote nothing.
- **Changed:** both places in the existing way, and the one check.

### Constitution check

Two completed runs, 113 standards each. The first named a real gap, the lost reasons about backup codes, and the code was changed. The second named two possible points, answered here.

- **Verify the state, not its symbol:** right. A common beginning of a word does not prove that the program chose it. The check now holds the two full names, and a test shows that a similar name stays hidden.
- **Observation needs structure:** the look at the first real stop has an owner and a place: it stands in the written list of open looks after an installation, and its result is entered there.

### Framework generality

A record that says something stopped also says why, in words the program itself chose and never in words from a page.
