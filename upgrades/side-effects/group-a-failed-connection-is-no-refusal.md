# Side-Effects Review — Group: a failed connection is no refusal, and four small things end or speak as they should

**Version / slug:** `group-a-failed-connection-is-no-refusal`

**Change class:** correction — corrects: observed: a rate check of a Codex account that could not reach the provider was handed to the judge for locked accounts as a refusal, 96 times between 5 and 22 December 2026, with false notices on 14 and 17 December; the daily note said every day that a key expires in 0 days, although it had expired 86.8 days before, and this key hid every other one, reported on 2 December 2026; found on 14 December 2026 by reading the code: a planned restart sends Ctrl-C and right after it a second signal, and the server log holds shutdowns that were cut in the middle; a notice about a held reply could not be given, and the log said only "TypeError", reported on 20 November 2026; on 12 December 2026 a warning about a failing job was kept for later delivery, the scheduler tried again and the same warning arrived twice — surface: the live rate check of Codex accounts and the judge behind it and the daily note about the connections between machines and the status behind it and the planned restart of the server, for example after an update and the log of the server and the warning about a failing job in its conversation

1. **Harm, one per member:** (1) Between 5 and 22 December 2026 the judge that looks for a locked Codex account was asked 96 times about a plain connection failure and could not decide. False notices were reported on 14 and 17 December. (2) The daily note about the connections between machines said every day that a key expires in 0 days. It had expired 86.8 days before, and as the smallest number it hid every key that could still be renewed in time. Reported on 2 December 2026. (3) A planned restart asked the server to close in order and sent a second signal at the same moment, on which the server leaves at once. The steps still to come were lost, for example notifications that waited. Found on 14 December 2026 by reading the code. (4) A notice about a held reply could not be given, and the log said only "TypeError"; nobody could tell which part had failed. Reported on 20 November 2026; one log had 24 such lines on 25 December 2026. (5) A warning about a failing job was kept for later delivery. The scheduler took that for a failed send, tried again, and the same warning arrived twice. Seen on 12 December 2026.
2. **Smallest change:** (1) When the whole error text says that the request could not be sent, the check is unavailable and carries no refusal. (2) The note names the next key that will expire, and separately one that has expired: the own one always, that of another machine for 14 days. (3) What runs under the server is only listed first; the server gets Ctrl-C and up to three seconds, and only what is still there after that gets the second signal. (4) The line in the log also names the step at which the notice failed and, where one is known, a plain code from a short fixed list. (5) The warning counts as recorded when the outbox has taken over sending it later, or when it was accepted and only the receipt could not be saved.
3. **Left out:** (1) the check whether a sign-in is needed, which still comes first; every other error text; and all rules by which an account is set aside. (2) the warning time of 14 days, the hourly check, the sentence for a key that expires soon, and the limit to the machines that belong together. (3) the forced cleanup of an unhealthy server, the three seconds, the wait for the port, and how the new server is started. (4) the notice, its retry, the delivery of the reply, and everything the error itself says: its message is never written. (5) the rules for raising a warning, choosing its recipient and trying again after an ordinary failure.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| A rate check that could not reach the provider carries no refusal | group-a-failed-connection-is-no-refusal.md | upgrades/side-effects/a-failed-connection-is-no-refusal.eli16.md |
| The daily note names the next key that expires, and an expired one separately | group-a-failed-connection-is-no-refusal.md | upgrades/side-effects/a-failed-connection-is-no-refusal.eli16.md |
| A planned restart gives the server time to close before anything is ended from outside | group-a-failed-connection-is-no-refusal.md | upgrades/side-effects/a-failed-connection-is-no-refusal.eli16.md |
| The log says at which step a notice about a held reply failed | group-a-failed-connection-is-no-refusal.md | upgrades/side-effects/a-failed-connection-is-no-refusal.eli16.md |
| A warning kept for later delivery is not sent a second time by the scheduler | group-a-failed-connection-is-no-refusal.md | upgrades/side-effects/a-failed-connection-is-no-refusal.eli16.md |

The members share no file. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** each corrects one thing that was seen or measured on a running server or in a report, and they are independent. One test run serves them, and each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; no member reads what another one writes.
- **Which setting removes it?** None is needed; a revert does.

## Side-effects questions

1. **Over-block:** A delay without a tracking number does not stop the usual retry.
2. **Under-block:** Other connection texts, for example a time-out while the answer is read, still go to the judge. An expired key of another machine is no longer named after the warning time; that machine names its own key itself. The daily note holds at most three sentences; the status still shows everything. A server that needs more than three seconds is still cut short, by its own short way. What the server does before the reporter is called "step: not named", and a code that is not on the list stays unsaid. A delay outside the shared list still lets the scheduler try again.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** no member gains authority. See docs/signal-vs-authority.md.
5. **Interactions:** none between the members; they share no file. An open suspicion about an account ends by its limit of 60 minutes or by a clean check, no longer by a judgment of a connection text. The job of the daily note passes the text on as it is; nothing else reads the field for the next key. A helper that ignores the second signal is forced about when the new server starts, two seconds later than before. The supervisor is asked after each wait whether it still has charge of the server. The start of the server is not changed. An older running server that meets the newer reporter ignores the mark. The outbox keeps its own delivery rules. A recorded attempt does not raise the count of delivered messages.
6. **External surfaces:** the result of the live rate check inside the server; no route, setting or stored data; one more optional field in GET /mesh/rope-health and one new sentence in the daily note; no route, setting or stored data; the planned restart; a server that closes slowly takes one second longer to come back; two longer lines in the log of the server; no route, setting or stored data; the warning about a failing job arrives once; no route, setting or migration.
7. **Multi-machine posture:** machine-local by design, as in the members' records.
8. **Rollback cost:** revert the commit, or one member's files. No migration.

## Framework generality

The rate check belongs to codex-cli accounts only. The daily note, the planned restart, the log of a failed notice and the warning about a failing job are the same for claude-code, codex-cli, gemini-cli and every other program that runs in a session.

## Self-action

unbounded-self-action: no timer or job is added.

## Tests

- The dead line: without the repair exactly the two planned of seven cases fail; with it all 206 unit cases of the 9 named files pass, none skipped.
- The expired key: without the repair exactly the seven planned of 49 cases fail; with it all 65 cases of the 6 named files pass (53 unit, 7 integration, 5 end to end), none skipped.
- The planned restart: without the repair exactly the eight planned of nine cases fail; with it all 409 cases of the 35 named files pass (389 unit, 19 integration, 1 end to end), none skipped.
- The failed notice: without the repair exactly the three planned of four cases fail; with it all 369 cases of the 32 named files pass (167 unit, 143 integration, 59 end to end), none skipped.
- The delayed warning: without the repair exactly the two planned of 21 cases fail; with it all 1308 cases of the 105 named files pass (1022 unit, 141 integration, 145 end to end); three more are switched off in main itself.

## 6b. Operator-surface quality

No new button or page. The daily note has one new sentence for a key that has expired, and two lines in the log are longer.

## 6c. Delight the user

Four answers or warnings that were wrong or incomplete are right.

No visible change: no rendered screen differs.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop or retry. A planned restart waits up to three seconds, and one more for a server that is too slow.

## Seen before

- **Searched:** see each member's section, by its author (2026-12-25).
- **Found:** see each member's section.
- **Differs:** each correction stands in the one place where the gap was.

## Constitution check

Checked once for each change on 25 December 2026, all five runs completed; every point is answered in the member's record: one for the dead line, with three possible points that are answered in its record, one for the expired key, with four possible points that are answered in its record, one for the planned restart, with four possible points that are answered in its text, one for the failed notice, with one possible point that is answered in its record, one for the delayed warning, with one possible point that is answered in its record.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

## Member: A dead line is no refusal

- **Harm:** between 5 and 22 December 2026 the judge that looks for a locked Codex account was asked 96 times about a plain connection failure, with two calls each time, and could not decide. False notices were reported on 14 and 17 December.
- **Smallest change:** when the whole error text says that the request could not be sent, the check is unavailable and carries no refusal.
- **Left out on purpose:** the check whether a sign-in is needed, which still comes first; every other error text; the first step of the exchange; and all rules by which an account is set aside.

### Summary of the change

readLiveCodexRateLimitsDetailed returns { kind: unavailable } without refusal when the full id-2 error text matches the anchored not-sent wording; isCodexAuthError is asked first. CodexDeviceLimitTripwire.afterCodexRead already returns on an absent refusal. Tier 1.

### Decision-point inventory

One, already there: whether an error text of the rate check is given to the judge. Only the exact text of a request that was not sent is left out.

### 1. Over-block

None. Nothing is refused that was not refused before.

### 2. Under-block

Other connection texts, for example a time-out while the answer is read, still go to the judge. Nobody has reported them.

### 3. Level-of-abstraction fit

Simplest sound route: the reader, because it alone sees the raw error; the parts behind it already know what an absent refusal means.

### Framework generality

It concerns codex-cli accounts only. claude-code and gemini-cli are read in another way and are not touched.

### 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

An open suspicion now ends by its limit of 60 minutes or by a clean check, and no longer by a judgment of a connection text. For an account that is set aside, such a failure neither starts the count of clean checks anew nor counts towards the stop after eight refusals. Its next check then comes with the next ordinary round, until one gets through. That is one reading without a model turn, and it still does not count as a clean one. The two limits themselves were there before and are not changed.

### 6. External surfaces

The result of the live rate check inside the server. No route, no setting and no stored data.

### 7. Multi-machine posture

Each machine checks its own Codex accounts, as before. Nothing more is sent.

### 8. Rollback cost

Revert the commit. Nothing is stored.

### Conclusion

In the trial a request that never left is not judged, and every other text still is. On 25 December 2026, outside the test runner, with the real reader, the real part that sets accounts aside, and made-up errors: the connection text reached the judge before and does not reach it now. The text itself comes from the real program: on the same day the installed Codex program, version 0.177.3, was started with an empty folder, a made-up sign-in and an address where nobody listens. It answered the rate check with exactly this text, code -32603 and no details beside it. From the log, not from a test: the reader of this change computed the fingerprint of the text with the address of the provider, and it is that of 113 judgments. Between 5 and 22 December 112 of them were undecided, 96 with two calls and 16 without any; an earlier one, on 29 November, used one call and found no device limit. The fingerprint ignores upper and lower case, digits and spacing.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. None needed. The change ends a repetition: the same text was judged at each new check.

### Evidence pointers

tests/unit/codex-rate-read-not-sent.test.ts. On 25 December 2026, outside the test runner, with the real reader, the real part that sets accounts aside, and made-up errors: the connection text reached the judge before and does not reach it now. The text itself comes from the real program: on the same day the installed Codex program, version 0.177.3, was started with an empty folder, a made-up sign-in and an address where nobody listens. It answered the rate check with exactly this text, code -32603 and no details beside it. From the log, not from a test: the reader of this change computed the fingerprint of the text with the address of the provider, and it is that of 113 judgments. Between 5 and 22 December 112 of them were undecided, 96 with two calls and 16 without any; an earlier one, on 29 November, used one call and found no device limit. The fingerprint ignores upper and lower case, digits and spacing.

### Seen before

- **Searched:** the reader, the poller that passes its result on, the part that sets accounts aside, the judge, their tests, open changes and changes not yet landed.
- **Found:** the part that sets accounts aside already says that a connection failure means nothing either way, and it stops when no refusal is attached. The reader attached one all the same.
- **Differs:** the judge keeps clear verdicts for the same text, but no undecided ones. To keep those too would have hidden the cause.

### Constitution check

One completed run on this text on 25 December 2026, 112 standards, three possible points, answered here; the code stays.

An earlier run on the same day gave four points, and two of them changed the work. One said that made-up errors do not show what the real program answers; the installed Codex program was then started without a connection, and its answer is now in the record beside the evidence from the log. The other said that the conclusion claimed more than the trial had shown; it now speaks of texts and not of every refusal.

- **Judgment Within Floors, the 60 minutes.** The limit was there before and is not changed. A suspicion alone sets no account aside, so nothing is lost when it ends. The next real refusal opens a new one, and that is judged.
- **Judgment Within Floors, the stop after eight refusals.** It was there before and is not changed. With this change it is reached less often without a reason, because a dead line no longer counts as one of the eight.
- **No Unbounded Loops.** The check has its fixed round, 15 minutes for each account by default, and that round is the same for every account, healthy or not. A dead line starts no extra check and no repetition inside a round, each check ends after its own time limit, and it uses no model turn. The waiting time that was already set for an account that is set aside is still kept.

### Second-pass review

**Reviewer:** No Security Stalls, a session that did not write the change, read the code at a5c0ced7.

**Verdict:** pass on the code, by reading, on 25 December 2026.

1. The sign-in is asked first. An answer of the provider, more words after the text or details beside it stay a refusal.
2. The wording is the one that was seen: its fingerprint, which ignores case, digits and spacing, is that of all 112 undecided judgments in the log.
3. A request that never left says nothing about the account, so it may neither lengthen the wait of an account that is set aside nor count towards the stop.
4. The first step is unchanged, and the result for the quota is "unavailable" before and after.

Tier 1. Runtime file: src/providers/adapters/openai-codex/observability/codexLiveRateLimitReader.ts. Test file: tests/unit/codex-rate-read-not-sent.test.ts.

- **Harm removed.** Between 5 and 22 December 2026 the judge that looks for a locked Codex account was asked 96 times about a plain connection failure, with two calls each time, and could not decide. False notices were reported on 14 and 17 December.
- **Smallest change.** When the whole error text says that the request could not be sent, the check is unavailable and carries no refusal.
- **Left out on purpose.** The check whether a sign-in is needed, which still comes first; every other error text; the first step of the exchange; and all rules by which an account is set aside.
- **Over-block and under-block.** Less: an account that is already set aside is no longer held longer because of a dead line.
- **Failure.** If the Codex program changes its wording, the text is judged again, as before this change.
- **Does the server wait?** None. One comparison of a text.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each machine checks its own Codex accounts, as before. Nothing more is sent.
- **External surfaces.** The result of the live rate check inside the server. No route, no setting and no stored data.
- **Rollback.** Revert the commit. Nothing is stored.

### Seen before

- **Searched:** the reader, the poller that passes its result on, the part that sets accounts aside, the judge, their tests, open changes and changes not yet landed.
- **Found:** the part that sets accounts aside already says that a connection failure means nothing either way, and it stops when no refusal is attached. The reader attached one all the same.
- **Differs:** the judge keeps clear verdicts for the same text, but no undecided ones. To keep those too would have hidden the cause.

### Constitution check

One completed run on this text on 25 December 2026, 112 standards, three possible points, answered here; the code stays.

An earlier run on the same day gave four points, and two of them changed the work. One said that made-up errors do not show what the real program answers; the installed Codex program was then started without a connection, and its answer is now in the record beside the evidence from the log. The other said that the conclusion claimed more than the trial had shown; it now speaks of texts and not of every refusal.

- **Judgment Within Floors, the 60 minutes.** The limit was there before and is not changed. A suspicion alone sets no account aside, so nothing is lost when it ends. The next real refusal opens a new one, and that is judged.
- **Judgment Within Floors, the stop after eight refusals.** It was there before and is not changed. With this change it is reached less often without a reason, because a dead line no longer counts as one of the eight.
- **No Unbounded Loops.** The check has its fixed round, 15 minutes for each account by default, and that round is the same for every account, healthy or not. A dead line starts no extra check and no repetition inside a round, each check ends after its own time limit, and it uses no model turn. The waiting time that was already set for an account that is set aside is still kept.

### Framework generality

It concerns codex-cli accounts only. claude-code and gemini-cli are read in another way and are not touched.

## Member: An expired key hides nothing

- **Harm:** on 2 December 2026 the daily digest said, as on every day before, that a key expires in 0 days. It had expired 86.8 days before. As it was the smallest number for ever, it also hid every key that could still be renewed in time.
- **Smallest change:** the digest names the next key that will expire, and separately a key that has expired: the own one of this machine always, that of another machine for as many days as the warning time.
- **Left out on purpose:** the warning time of 14 days, the hourly check, the sentence for a key that expires soon, and the limit to the machines that belong together.

### Summary of the change

soonestKeyExpiry takes only keys with a date ahead. expiredKey takes those with a date behind: self first, whatever its age, else the latest peer within peerDays, which is keyExpiryWarnDays. warn is true for an expired key or one within the warning time. composeDigest has a sentence for each. Tier 1.

### Decision-point inventory

One, already there: whether the digest warns. It informs and stops nothing.

### 1. Over-block

None. Nothing is refused.

### 2. Under-block

An expired key of another machine is no longer named after the warning time. That machine names its own key every day itself. The digest holds at most three sentences; with two about connections and one about an expired key, the one about the next key drops out. The status still shows both.

### 3. Level-of-abstraction fit

Simplest sound route: the function that picks the date, because the digest, the warning and the status all take it from there.

### Framework generality

No difference between claude-code, codex-cli and gemini-cli.

### 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The daily digest job passes the text on as it is. No other code and no page reads the field soonest.

### 6. External surfaces

One more optional field in GET /mesh/rope-health and one new sentence in the daily digest. No new route, no new setting and no stored data.

### 7. Multi-machine posture

Each machine reads the keys it sees itself, as before, and speaks about its own first. Every other machine reports its own expired key itself.

### 8. Rollback cost

Revert the commit. Nothing is stored.

### Conclusion

The digest warns about keys that can be renewed, and calls an expired one expired. On 25 December 2026, outside the test runner, with made-up dates: with a key gone for 87 days and one that expires in a week, the old digest said "expires in 0 days" and did not name the second one. The new one names only the second one.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. None needed. The hourly check existed before and is unchanged.

### Evidence pointers

tests/unit/rope-health-expired-key.test.ts, tests/unit/tailscaleStatusParser.test.ts, tests/unit/RopeHealthMonitor.test.ts. On 25 December 2026, outside the test runner, with made-up dates: with a key gone for 87 days and one that expires in a week, the old digest said "expires in 0 days" and did not name the second one. The new one names only the second one.

### Seen before

- **Searched:** the reader of the key dates, the digest, both earlier corrections of this warning, open changes and changes not yet landed.
- **Found:** in August a device that did not belong to the machines caused the same endless warning. Since then only machines that belong together count.
- **Differs:** that change helps for foreign devices. This one is about a machine that does belong.

### Constitution check

One completed run on this text on 25 December 2026, 112 standards, four possible points, answered here; the code stays.

- **Judgment Within Floors, the 14 days.** A machine that has been off for 15 days can still come back, that is true. But only somebody at that machine can renew its key, and it names its own expired key every day as soon as it runs, for as long as it takes. What ends after two weeks is only the repetition by the others. The status still shows the machine.
- **Judgment Within Floors, three sentences.** That limit was there before and is not changed. The record names the case in which the sentence about the next key drops out. The status shows both keys then too.
- **Verify the State, Not Its Symbol.** The change does not claim that a silent machine is gone. It stops repeating a sentence nobody can act on from here. Before, the same silence hid a key that could still be renewed.
- **Live-User-Channel Proof Before Done.** Right, and not claimed: the dates in the tests are made up. After the installation one real daily note is looked at.

### Second-pass review

**Reviewer:** No Security Stalls, a session that did not write the change, read the code at 18b8a23c. Increasing Throughput, which gave the start, read it too.

**Verdict:** pass on the code, by reading, on 25 December 2026.

1. An own expired key is true and repairable every day until somebody signs in again, and only this machine can say it. A peer that is silent for weeks is a machine that is gone.
2. The next key is never in the past any more, so nothing old can hide it. Both values are emptied when the program is missing or its answer can not be read.
3. The three edited old cases describe exactly the changed behaviour, and the moved date keeps the purpose of its case.
4. The warning time now has two uses: whoever sets it to 30 also hears about an expired peer for 30 days.

Tier 1. Runtime file: src/core/tailscaleStatusParser.ts, src/monitoring/RopeHealthMonitor.ts. Test file: tests/unit/rope-health-expired-key.test.ts, tests/unit/tailscaleStatusParser.test.ts, tests/unit/RopeHealthMonitor.test.ts.

- **Harm removed.** On 2 December 2026 the daily digest said, as on every day before, that a key expires in 0 days. It had expired 86.8 days before. As it was the smallest number for ever, it also hid every key that could still be renewed in time.
- **Smallest change.** The digest names the next key that will expire, and separately a key that has expired: the own one of this machine always, that of another machine for as many days as the warning time.
- **Left out on purpose.** The warning time of 14 days, the hourly check, the sentence for a key that expires soon, and the limit to the machines that belong together.
- **Over-block and under-block.** Less: a machine that has been gone for longer than the warning time no longer causes a warning.
- **Failure.** A key without a date, or with one that can not be read, counts nowhere, as before. When the program for the line is missing, both values are empty.
- **Does the server wait?** None. The same hourly answer is read.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each machine reads the keys it sees itself, as before, and speaks about its own first. Every other machine reports its own expired key itself.
- **External surfaces.** One more optional field in GET /mesh/rope-health and one new sentence in the daily digest. No new route, no new setting and no stored data.
- **Rollback.** Revert the commit. Nothing is stored.

### Seen before

- **Searched:** the reader of the key dates, the digest, both earlier corrections of this warning, open changes and changes not yet landed.
- **Found:** in August a device that did not belong to the machines caused the same endless warning. Since then only machines that belong together count.
- **Differs:** that change helps for foreign devices. This one is about a machine that does belong.

### Constitution check

One completed run on this text on 25 December 2026, 112 standards, four possible points, answered here; the code stays.

- **Judgment Within Floors, the 14 days.** A machine that has been off for 15 days can still come back, that is true. But only somebody at that machine can renew its key, and it names its own expired key every day as soon as it runs, for as long as it takes. What ends after two weeks is only the repetition by the others. The status still shows the machine.
- **Judgment Within Floors, three sentences.** That limit was there before and is not changed. The record names the case in which the sentence about the next key drops out. The status shows both keys then too.
- **Verify the State, Not Its Symbol.** The change does not claim that a silent machine is gone. It stops repeating a sentence nobody can act on from here. Before, the same silence hid a key that could still be renewed.
- **Live-User-Channel Proof Before Done.** Right, and not claimed: the dates in the tests are made up. After the installation one real daily note is looked at.

### Framework generality

No difference between claude-code, codex-cli and gemini-cli.

## Member: A restart lets the server finish

- **Harm:** a planned restart asks the server with Ctrl-C to close in order. At the same moment the cleanup sent a second signal to everything that ran under it, and the server is one of those. On a second signal the server closes its databases, releases its lock and leaves at once. The steps that were still to come were lost, for example notifications that waited or the last state of a conversation. Found by reading the code on 14 December 2026.
- **Smallest change:** what runs under the server is only listed first. The server gets Ctrl-C and up to three seconds. Only what is still there after that gets the second signal.
- **Left out on purpose:** the forced cleanup of an unhealthy server, the three seconds, the wait for the port, and how the new server is started.

### Summary of the change

performGracefulRestart lists the children first, sends Ctrl-C, waits three seconds and ends only what is left; the session is ended a second later if it is still there. The start time is read again before each signal. Tier 1, the lightest of the review levels: one file, no data, undone by a revert.

### Decision-point inventory

One: whether a process number still belongs to the process that was listed.

### 1. Over-block

None. Nothing is refused.

### 2. Under-block

A server that needs more than three seconds is cut short by its own short way.

### 3. Level-of-abstraction fit

Simplest sound route: the one function that restarts the server on purpose, and the cleanup it shares with the forced ways.

### Framework generality

No difference: the server is stopped and started in the same way for an agent on claude-code, codex-cli or gemini-cli.

### 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

A helper that ignores the second signal is forced about when the new server starts; before, this came two seconds earlier. The supervisor is asked after each wait whether it still has charge of the server.

### 6. External surfaces

The planned restart. No route, request format, limit or screen changes.

### 7. Multi-machine posture

No state. Each machine restarts its own server, as before.

### 8. Rollback cost

Revert the commit. No data changes.

### Conclusion

A server that is restarted on purpose closes in its own order, and only what stays behind is ended from outside. Simulated processes and a simulated clock only. No real server was restarted for this. A look at the log after the first real restart is owed.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. No request, timer or loop is added.

### Evidence pointers

tests/unit/lifeline/graceful-restart-one-signal.test.ts. Simulated processes and a simulated clock only. No real server was restarted for this. A look at the log after the first real restart is owed.

### Seen before

- **Searched:** every caller of the cleanup, the signal handlers of the server, the tests of the supervisor, open pull requests and waiting changes.
- **Found:** the server has an orderly way for the first signal and a short one for the second. Both stay as they are.
- **Joins:** one waiting change touches another place in the same file and joins without a conflict.

### Constitution check

One completed run, 112 standards, four possible points, answered here; the code stays.

- **Are three seconds a deadline without a reason (Rule 57)?** The three seconds were there before and did not count, because the second signal came at once. This change makes them real. A longer time is a question of its own: during it nobody is served.
- **Is one second after the second signal too short for closing the databases (Rule 57)?** On the second signal the server closes them in one step, before anything else, and leaves. Before this change there was no such second at all.
- **Was the fault seen on a real server (Rule 70)?** The log of a real server holds five shutdowns that were cut in the middle. It does not say which restart caused each. The change itself is tested with simulated processes, because restarting a real server for a test would stop the agent.
- **Is the look after the first real restart tracked (Rule 71)?** Yes, in the list of looks that Claude Builder One owes after an installation.

### Second-pass review

**Reviewer:** No Security Stalls, a session that did not write the change, read the code at 922106e6 on 25 December 2026. Claude Builder One wrote the code, the tests and this record.

**Verdict:** PASS on the code

1. The first version ended the session of a slow server after three seconds, before the server had its second signal. That was worse than before and was changed on this reader's word: the signal comes first, and the session is ended a second later only if it is still there.
2. A quick server gets one signal and no extra wait.
3. The supervisor is asked after each of the three waits whether it still has charge of the server.
4. The start time of a process is read again before each signal. The forced ways are unchanged except for that.
5. A helper that ignores the second signal is now forced about when the new server starts, or up to a second after it; before, it was two seconds before the start. Never seen as a harm.
6. The planned red run was accepted: exactly eight of nine. Everything is simulated, so a look at the log after the first real restart is owed.

Tier 1. Runtime file: src/lifeline/ServerSupervisor.ts. Test file: tests/unit/lifeline/graceful-restart-one-signal.test.ts.

- **Harm removed.** A planned restart asks the server with Ctrl-C to close in order. At the same moment the cleanup sent a second signal to everything that ran under it, and the server is one of those. On a second signal the server closes its databases, releases its lock and leaves at once. The steps that were still to come were lost, for example notifications that waited or the last state of a conversation. Found by reading the code on 14 December 2026.
- **Smallest change.** What runs under the server is only listed first. The server gets Ctrl-C and up to three seconds. Only what is still there after that gets the second signal.
- **Left out on purpose.** The forced cleanup of an unhealthy server, the three seconds, the wait for the port, and how the new server is started.
- **Over-block and under-block.** Over-block: none, nothing is refused. Under-block: a server that needs more than three seconds is still cut short, by its own short way, as it was before.
- **Failure.** If Ctrl-C cannot be sent, the signals after it still come. If the start time of a process cannot be read, it gets no signal.
- **Does the server wait?** No.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** No state. Each machine restarts its own server, as before.
- **External surfaces.** The planned restart. No route, request format, limit or screen changes.
- **Rollback.** Revert the commit. No data changes.

### Seen before

- **Searched:** every caller of the cleanup, the signal handlers of the server, the tests of the supervisor, open pull requests and waiting changes.
- **Found:** the server has an orderly way for the first signal and a short one for the second. Both stay as they are.
- **Joins:** one waiting change touches another place in the same file and joins without a conflict.

### Constitution check

One completed run, 112 standards, four possible points, answered here; the code stays.

- **Are three seconds a deadline without a reason (Rule 57)?** The three seconds were there before and did not count, because the second signal came at once. This change makes them real. A longer time is a question of its own: during it nobody is served.
- **Is one second after the second signal too short for closing the databases (Rule 57)?** On the second signal the server closes them in one step, before anything else, and leaves. Before this change there was no such second at all.
- **Was the fault seen on a real server (Rule 70)?** The log of a real server holds five shutdowns that were cut in the middle. It does not say which restart caused each. The change itself is tested with simulated processes, because restarting a real server for a test would stop the agent.
- **Is the look after the first real restart tracked (Rule 71)?** Yes, in the list of looks that Claude Builder One owes after an installation.

### Framework generality

No difference: the server is stopped and started in the same way for an agent on claude-code, codex-cli or gemini-cli.

## Member: A failed notice names its step

- **Harm:** on 20 November 2026 a notice about a held reply could not be given, and the log said only "TypeError". Nobody could tell which part had failed. The present log of a server had 24 such lines on 25 December 2026, all with only "Error" as the reason.
- **Smallest change:** the line in the log now also names the step at which the notice failed and, where one is known, a plain code from a short fixed list.
- **Left out on purpose:** the notice, its retry, the delivery of the reply, and everything the error itself says: its message is never written.

### Summary of the change

failedWhile(step, work) in SessionDeliveryReporter puts the step on the error under a symbol and throws the same error again. deliveryNoticeFailure in SessionDeliveryNotice writes name, step and a code only if it is in PLAIN_FAILURE_CODES; TelegramOriginRuntime uses it at both places. The reporter is loaded at the moment of use and can be newer than the modules a running server holds, so it imports nothing new. Tier 1.

### Decision-point inventory

None. The line informs and decides nothing.

### 1. Over-block

None.

### 2. Under-block

"step: not named" covers what the server does before the reporter, for example loading it. A code that is not on the list stays unsaid. The kind of the error is written exactly as before.

### 3. Level-of-abstraction fit

Simplest sound route: the reporter, because it alone knows its steps, and the two places that already write the line.

### Framework generality

No difference between claude-code, codex-cli and gemini-cli.

### 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

src/commands/server.ts is not changed. An older running server that meets the newer reporter ignores the mark.

### 6. External surfaces

Two lines in the log of the server are longer. No route, no setting and no stored data.

### 7. Multi-machine posture

Each machine writes its own log, as before.

### 8. Rollback cost

Revert the commit. Nothing is stored.

### Conclusion

The log says where a notice failed, and still nothing that could name a person or a secret. On 25 December 2026, outside the test runner, with the real runtime and the real part that gives the notice: for a refused connection the old line ended with "TypeError", the new one with "TypeError, step: sending the notice, code: ECONNREFUSED".

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. None needed. The scan and its retry existed before and are unchanged.

### Evidence pointers

tests/integration/delivery-notice-failure-step.test.ts. On 25 December 2026, outside the test runner, with the real runtime and the real part that gives the notice: for a refused connection the old line ended with "TypeError", the new one with "TypeError, step: sending the notice, code: ECONNREFUSED".

### Seen before

- **Searched:** both places that write such a line, the part that gives the notice, what the server does before it, open changes and changes not yet landed.
- **Found:** the same error arrives at both places unchanged, so one mark on it is enough for both.
- **Differs:** earlier changes say when a notice is due. None says why one failed.

### Constitution check

One completed run on this text on 25 December 2026, 112 standards, one possible point, answered here; the code stays.

- **Verify the State, Not Its Symbol.** If one error object failed twice at different steps, the first step would stay on it. In this code an error is made anew at each failure, and no place keeps one to throw it again, so the case has not been seen. The reader of this change noted the same. Taking the first step is the better choice in any case: that is where it broke.

### Second-pass review

**Reviewer:** No Security Stalls, a session that did not write the change, read the code at f38cd0a4. Increasing Throughput, which gave the start, read it too.

**Verdict:** pass on the code, by reading, on 25 December 2026.

1. Every code of the list may be written: each says only what kind of failure it was, none names an address, a file or a person, and a code outside the list stays unsaid.
2. The mark on the error is acceptable. An older running server can meet a newer reporter; the mark then does nothing.
3. The same error goes on, so the retry of the scan and the state of the reply are untouched.
4. If an error object is used twice, the first step stays on it. Not seen, a note.

Tier 1. Runtime file: src/messaging/telegram-origin/SessionDeliveryNotice.ts, src/messaging/telegram-origin/SessionDeliveryReporter.ts, src/messaging/telegram-origin/TelegramOriginRuntime.ts. Test file: tests/integration/delivery-notice-failure-step.test.ts.

- **Harm removed.** On 20 November 2026 a notice about a held reply could not be given, and the log said only "TypeError". Nobody could tell which part had failed. The present log of a server had 24 such lines on 25 December 2026, all with only "Error" as the reason.
- **Smallest change.** The line in the log now also names the step at which the notice failed and, where one is known, a plain code from a short fixed list.
- **Left out on purpose.** The notice, its retry, the delivery of the reply, and everything the error itself says: its message is never written.
- **Over-block and under-block.** None. Nothing is refused.
- **Failure.** If an error can not be marked, the line says "step: not named", and the error goes on unchanged.
- **Does the server wait?** None. A mark on an error and one line of text.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each machine writes its own log, as before.
- **External surfaces.** Two lines in the log of the server are longer. No route, no setting and no stored data.
- **Rollback.** Revert the commit. Nothing is stored.

### Seen before

- **Searched:** both places that write such a line, the part that gives the notice, what the server does before it, open changes and changes not yet landed.
- **Found:** the same error arrives at both places unchanged, so one mark on it is enough for both.
- **Differs:** earlier changes say when a notice is due. None says why one failed.

### Constitution check

One completed run on this text on 25 December 2026, 112 standards, one possible point, answered here; the code stays.

- **Verify the State, Not Its Symbol.** If one error object failed twice at different steps, the first step would stay on it. In this code an error is made anew at each failure, and no place keeps one to throw it again, so the case has not been seen. The reader of this change noted the same. Taking the first step is the better choice in any case: that is where it broke.

### Framework generality

No difference between claude-code, codex-cli and gemini-cli.

## Member: A delayed warning arrives once

- **Harm:** On 12 December 2026 a warning was kept for later delivery. The scheduler tried again and the same warning arrived twice.
- **Smallest change:** Record the warning when the outbox has taken responsibility for sending it later or when the service has accepted it but the receipt could not be saved.
- **Left out on purpose:** The rules for raising a warning, choosing its recipient and trying again after an ordinary failure stay the same.

### Summary of the change

JobScheduler shares TELEGRAM_RETRIED_HOLD_REASONS with TelegramAdapter. A held outcome requires a non-null operationId and a listed reason. An accepted-unrecorded outcome also records the alert and sets the next eligible time 24 hours ahead.

### Decision-point inventory

The decision is who should make the next attempt.

### 1. Over-block

A delay without a tracking number does not stop the usual retry.

### 2. Under-block

A delay outside the shared list still allows the scheduler to try again.

### 3. Level-of-abstraction fit

Simplest sound route: The scheduler decides whether to send another copy and can use the delivery answer it already receives.

### Framework generality

The scheduler handles this warning regardless of which program ran the job.

### 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The outbox keeps its own delivery rules. A recorded attempt does not increase the count of delivered messages.

### 6. External surfaces

The person following a failing job sees the warning in the conversation.

### 7. Multi-machine posture

The machine sending the warning uses the answer it receives for that attempt. No other machine is asked to send a copy.

### 8. Rollback cost

Revert the commit. No migration or state repair.

### Conclusion

A delayed warning has one sender responsible for the next attempt. The report of 12 December described a delayed warning followed by another copy from the scheduler.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. The existing reminder schedule handles continuing failures.

### Evidence pointers

tests/unit/job-failure-alert-escalation.test.ts. The report of 12 December described a delayed warning followed by another copy from the scheduler.

### Seen before

- **Searched:** I followed a failure warning from the scheduler to the outbox and checked which delays the outbox handles itself.
- **Found:** Only some reasons for a delay lead to another send by the outbox. The scheduler treated every delay as a failed send.
- **Differs:** The scheduler now uses the same list of reasons as the outbox and also checks for a tracking number.

### Constitution check

One completed run, 112 standards, one possible point, answered here; the code stays.

- **Is a wait of 24 hours after such an answer a guess, and can it hide a needed reminder?** The number is not new. The scheduler already waits this long after an alert that was recorded without a visible message, and this change treats a taken-over alert the same way. It is true that a reminder after one hour is no longer sent in this case. The alert itself still reaches the reader through the outbox, every further failure of the job stays in its history, and the reminder comes after a day if the job keeps failing. A second copy within minutes was the fault that was seen; a missing early reminder was not. The paper names this limit.

### Second-pass review

**Reviewer:** Ladder Operations, a session that did not write the change, read the code at 3048cb84 and again at 5ddd7b15, where four cases of the test gained one line. Increasing Throughput gave the order and read it as well, which is not an independent reading.

**Verdict:** PASS on the code, on 25 December 2026, by reading. The proof are the runs named in this record, not this reading.

1. The scheduler and the outbox now use one list of reasons, so they cannot drift apart. A delay counts as taken over only with a reason from that list and a tracking number.
2. An alert that the service accepted without a saved receipt is recorded once. An error without any confirmation is tried again as before.
3. The first version took every delay as taken over; the reader found that, and the second version corrects it.
4. Two cases of the first test could never pass, because a second attempt reads the loaded job, which had no conversation in the made-up setup. The runs showed it; the test now loads the job the way the program does.

Tier 1. Runtime file: src/messaging/TelegramAdapter.ts, src/scheduler/JobScheduler.ts. Test file: tests/unit/job-failure-alert-escalation.test.ts.

- **Harm removed.** On 12 December 2026 a warning was kept for later delivery. The scheduler tried again and the same warning arrived twice.
- **Smallest change.** Record the warning when the outbox has taken responsibility for sending it later or when the service has accepted it but the receipt could not be saved.
- **Left out on purpose.** The rules for raising a warning, choosing its recipient and trying again after an ordinary failure stay the same.
- **Over-block and under-block.** If the outbox never finishes a send it took on, another warning from the scheduler can be delayed for a day.
- **Failure.** The scheduler keeps trying after a network failure or a delay it cannot confirm the outbox will handle.
- **Does the server wait?** The server does not wait for the delayed message to arrive.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The machine sending the warning uses the answer it receives for that attempt. No other machine is asked to send a copy.
- **External surfaces.** The person following a failing job sees the warning in the conversation.
- **Rollback.** Revert the commit. No migration or state repair.

### Seen before

- **Searched:** I followed a failure warning from the scheduler to the outbox and checked which delays the outbox handles itself.
- **Found:** Only some reasons for a delay lead to another send by the outbox. The scheduler treated every delay as a failed send.
- **Differs:** The scheduler now uses the same list of reasons as the outbox and also checks for a tracking number.

### Constitution check

One completed run, 112 standards, one possible point, answered here; the code stays.

- **Is a wait of 24 hours after such an answer a guess, and can it hide a needed reminder?** The number is not new. The scheduler already waits this long after an alert that was recorded without a visible message, and this change treats a taken-over alert the same way. It is true that a reminder after one hour is no longer sent in this case. The alert itself still reaches the reader through the outbox, every further failure of the job stays in its history, and the reminder comes after a day if the job keeps failing. A second copy within minutes was the fault that was seen; a missing early reminder was not. The paper names this limit.

### Framework generality

The scheduler handles this warning regardless of which program ran the job.
