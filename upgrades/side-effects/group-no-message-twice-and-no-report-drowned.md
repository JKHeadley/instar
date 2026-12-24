# Side-Effects Review — Group: one key for each message, and one report a day for the same fault

**Version / slug:** `group-no-message-twice-and-no-report-drowned`

**Change class:** correction — corrects: observed: seven times between 25 November and 22 December 2026 one Telegram message was booked and handled twice by one server, 9 to 85 seconds apart; on 2026-12-24 all 1,000 stored reports of one server were automatic, 996 of them copies of four titles, so a report filed by a person was gone within a day — surface: Telegram forward route, exactly-once gate; degradation reporter, feedback list

1. **Harm, one per member:** Seven times between 25 November and 22 December 2026 one Telegram message was booked and handled twice by one server, 9 to 85 seconds apart. For the same reason the check for stuck messages could never give an answer. On 24 December 2026 all 1,000 stored reports of one server were automatic and covered 23 hours; copies of four titles made up 996 of them, so a report filed by a person or a session was pushed out within a day.
2. **Smallest change:** a message has one key, its message number, and the server remembers in memory whether it handed the message over; the same feature with the same reason is filed once in 24 hours.
3. **Left out:** each member's own list is in its section below. Nothing was added for the grouping.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| A message is known by its message number, and the server remembers whether it handed the message over | group-no-message-twice-and-no-report-drowned.md | upgrades/side-effects/no-message-twice-and-no-report-drowned.eli16.md |
| The same feature with the same reason is filed once in 24 hours | group-no-message-twice-and-no-report-drowned.md | upgrades/side-effects/no-message-twice-and-no-report-drowned.eli16.md |

The two members share no file. Each was read alone by somebody other than its author. They are tested and landed together, so no version with only one of them exists.

## Decision points

- **Why together:** one test run serves both. Each can be undone alone, because no file is shared.
- **What was screened:** the members' test lists on this head, and once the tests that read whole source folders.
- **Interactions between the members:** none. One is the gate for incoming messages; the other decides how often an automatic fault is filed as a report.
- **Which setting removes it?** None.

## Framework generality

Neither member has a branch on claude-code, codex-cli or gemini-cli. The gate stands before any session is chosen; the reporter files faults of the server itself.

## Side-effects questions

1. **Over-block:** a copy that arrives while the first is still running is answered with 503 and stays in the lifeline's queue; it is not lost. Maintainers no longer see from the reports how often a fault occurs; the local record still holds every occurrence.
2. **Under-block:** after a restart, a message that was handed over but not answered can be handled twice, as before. A fault whose reason holds a changing number is still filed each time.
3. **Level of abstraction:** each rule stands in the one place that makes the decision already.
4. **Signal vs authority:** no new authority. Both are fixed rules on exact facts.
5. **Interactions:** the check for stuck messages now finds its message and can do its work; the alert beside the report is unchanged. See each member's section.
6. **External surfaces:** the forward route on the local server can answer 503 with a retry time, which the lifeline already handles. Fewer reports leave the server.
7. **Multi-machine posture:** both memories belong to one process on one machine. Nothing new is sent between machines.
8. **Rollback cost:** revert the commit, or one member's files. No stored format changes.

## Self-action

unbounded-self-action: no loop, timer or retry is added; an existing repeated send becomes rarer.

## Class-Closure Declaration

unbounded-self-action: closure n/a, for the reason above.

## Seen before

- **Searched:** the history of the exactly-once gate and of the reports, by each member's author (2026-12-24).
- **Differs:** see each member's section.

## Constitution check

Each change had its own run on 24 December 2026. Answers:

- **The Operator Channel Is Sacred, Verify the State, Not Its Symbol (one key):** right, and the code was changed. A reply no longer marks a message that was not handed over, so a failed message is not lost after a restart. One case drives this through the real reply route and a second server.
- **Judgment Within Floors (one key):** the limit of three replays belongs to the check for stuck messages and is not changed. The memory of 2,000 short keys stays well under a megabyte.
- **Judgment Within Floors (one report a day):** a fault that comes back within the day with the same reason is not filed again; the local record and the alert show it.
- **Capacity Safety, Bounded Blast Radius (one report a day):** the memory is emptied at 1,000 different reasons. Before, every occurrence was filed, so this is never worse.
- **A Refusal Stays a Refusal, Testing Integrity (one report a day):** answered in the member's record; no change to the code.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. Its verdict on the combined commit is given with the hand-in.

## Member: One key for each Telegram message

Seven times between 25 November and 22 December one Telegram message was booked and handled twice by one server, 9 to 85 seconds apart; for the same reason the check for stuck messages could never give an answer.
A message now has one key, its message number, and the server remembers in memory whether it handed the message over.
Left out: a new column, the format of the lifeline's queue, the rules for marking a reply, and moving rows that exist.

### Summary of the change

Tier 1. `src/server/routes.ts` builds the key from the message number when it is above 0, else from the update number, else as before. `HandoverMemory` in `src/messaging/ingressDedup.ts` holds per key whether this process is working on the message, handed it over, or failed. It is asked before the ledger. The reply route marks a message as answered only when this server handed it over.

### Decision-point inventory

Two existing decisions change. A reply no longer marks a message that this server is still working on or failed to hand over. And whether a forwarded message is acted on or dropped as a copy:

- working in this process: answer 503 with a retry time, the lifeline keeps the message;
- handed over by this process: dropped;
- failed in this process: handled, whatever the ledger says;
- unknown, booked by an earlier process and not answered: handled, with a fresh start time;
- unknown and already answered: dropped, as before.

### 1. Over-block

A reply marks the newest booked message of a topic as answered, whichever message it was meant for. If that newest one had failed, its replay would have looked like a copy of an answered message. That is closed twice: a failed message is handled whatever the ledger says, and a reply no longer marks it, so a new server handles it too.

### 1b. Simplest robust route

Changing only the key would be smaller, but it would drop a message whose first request failed after booking. Keeping the update number in the lifeline's queue has the same fault. The memory in one process is the smallest addition that closes it, and it needs no stored field.

### 2. Under-block

After a restart a message that was handed over but not answered can be handled twice, as before. Losing it would be worse. After a move between machines each machine may still handle a message once. Where the ledger is switched off nothing changes. The count comes from the ledger of one server. For six of the seven no requested restart is recorded near the time; a crash would not show in that record.

### 3. Level-of-abstraction fit

The gate stays in the forward route; its memory stands beside the ledger's own decision function.

### 4. Signal vs authority compliance

Under docs/signal-vs-authority.md this is a fixed rule on exact facts: the same number and the process's own record. It judges no content.

### 4b. Judgment-point check

No judgment by a model is added.

### 5. Interactions

The check for stuck messages now finds the message in the conversation. A message that was read and never answered can therefore be run again, up to three times, and is then reported; that is the check's stated purpose, and five rows in a month were in that state. A machine that takes a message over for another one already books it under the message number, so its mark can now fit the first machine's row. Button presses use another route.

### 6. External surfaces

The forward route on the local server answers 503 with `retryAfterMs` for a copy that arrives while the first is running. The lifeline already handles that answer: the message stays in its queue, and the try counts only toward the limit of 100 for a server that cannot be reached.

### 6b. Operator-surface quality

Unchanged.

### 6c. Delight the user

A person who writes while the server is slow is not answered twice.

### 7. Multi-machine posture

The memory belongs to one process on one machine. It also holds messages that another machine owns, which this machine only passes on. Nothing new is sent between machines.

### 8. Rollback cost

A revert. No stored format changes.

### Self-action

None. No loop, timer or retry is added; the lifeline's existing retry limits apply.

### Related work

#2775 added the check for a reply on another machine, which could not work with the update number. #971 stopped messages that were already handled from running again.

### Seen before

Yes: handling a message twice was corrected in #971 and #2775 in other places. This is the first correction of the key itself.

### Class-Closure Declaration

unbounded-self-action: n/a, no loop, timer or retry is added; the memory holds at most 2,000 entries.

### Tests

Ten cases in `tests/integration/exactly-once-ingress.test.ts` drive the real route: the copy without the update number, a topic another machine owns, a hand-over that threw and whose row was marked by another reply, a reply through the real reply route followed by a new server, a 503 before routing is ready, a row booked by an earlier server, the number 0, two messages in one topic, and the memory when the caller has hung up. The two existing e2e files cover the live route.

### Constitution check

One run at 10:03 Pacific on 24 December on the side-effects record, 112 standards, six advisory findings. The first three changed the code.

- **"The Operator Channel Is Sacred", "Verify the State, Not Its Symbol", "Nothing that mattered is silently lost":** right. The version checked still lost a failed message when a reply to another one marked it as answered and the server restarted. A reply no longer marks a message that was not handed over, and one case drives that through the real reply route and a second server.
- **"Judgment Within Floors", three replays:** that limit belongs to the check for stuck messages and is not changed here. After it the person is told.
- **"Judgment Within Floors", 2,000 entries:** one entry is a short key, so this is well under a megabyte. The same server booked about 1,000 messages in a month, and a replay comes within minutes.
- **"The boundary is checkable":** questions for the operator: none.

### Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author, 24 December. The first design dropped a copy when its row was answered; the reviewer showed that this can lose a message and proposed the memory used here. It then passed the code of the final version at 10:05. A second session, for small failures, named the 503 after booking as a case.

## Member: The same automatic fault is reported once a day

On 24 December all 1,000 stored reports of one server were automatic and covered 23 hours; copies of four titles made up 996 of them, so a report filed by a person or a session was pushed out within a day.
The same feature with the same reason is now filed once in 24 hours.
Left out: a count of the repeats in the report, a separate limit for reports people file, clearing old entries, and the causes of the four faults.

### Summary of the change

Tier 1. In `src/monitoring/DegradationReporter.ts` the method that files a report remembers feature and reason with the time of filing. A repeat within 24 hours is marked as reported and not filed. A filing that fails is forgotten, so the next occurrence tries again.

### Decision-point inventory

One: file this occurrence as a report or not. Before, always. Now, when the same feature and reason was not filed in the last 24 hours by this process.

### 1. Over-block

A maintainer no longer sees from the reports how often a fault occurs. The local record of the server keeps every occurrence. A fault that changes its reason is filed at once.

### 1b. Simplest robust route

A larger list would only move the hour at which it is full. A separate limit for automatic reports would keep people's reports, but still send every copy to the maintainers. No setting exists for this.

### 2. Under-block

A reason that holds a changing number is a new reason each time and is still filed. None of the four titles does. After a restart each lasting fault is filed once more. If the first filing is still under way and then fails, a repeat in that moment counts as filed; the next one files it.

### 3. Level-of-abstraction fit

The rule stands where the report is filed, next to the pause that the alert already has.

### 4. Signal vs authority compliance

Under docs/signal-vs-authority.md a report is a signal. No authority changes.

### 4b. Judgment-point check

No judgment by a model is added. The rule compares two texts and a time.

### 5. Interactions

The alert to a person, the repair attempt, the open-fault list and the local record do not change. Tests that wait for the first report still get it.

### 6. External surfaces

Fewer reports leave the server. Their form does not change.

### 6b. Operator-surface quality

The list of reports shows what people filed again.

### 6c. Delight the user

A problem a person reported can be found again later.

### 7. Multi-machine posture

Each machine files for itself, as before; the same fault on two machines is filed by each.

### 8. Rollback cost

A revert. Nothing is stored.

### Self-action

None is added. An existing repeated send becomes rarer.

### Related work

#4104 limited one start-up warning of the conversation graph to one in 15 minutes. #5074 did the same for two log lines.

### Seen before

Yes: repeats of one kind of message were limited in #4104 and #5074 where they were written. This is the first limit where reports are filed, for all of them.

### Class-Closure Declaration

unbounded-self-action: closed for this path, a lasting fault files at most one report a day for each reason; the memory holds at most 1,000 entries and is then emptied.

### Tests

One unit case: twenty occurrences give one report and twenty local records, another reason gives a second report at once, a day later the fault is filed again, and a filing that failed is tried again. No integration or e2e test is added: no route, setting or stored format changes.

### Constitution check

One run at 10:06 Pacific on 24 December on the side-effects record, 112 standards, five advisory findings, no change to the code made.

- **"Judgment Within Floors", 24 hours:** a fault that comes back within the day with the same reason is not filed again. The local record and the alert show it. The report exists to tell the maintainers that a fault exists, and that is on file.
- **"Capacity Safety" and "Bounded Blast Radius", emptying at 1,000 entries:** more than 1,000 different reasons in a day would file some of them again. Before, every occurrence was filed, so this is never worse. The server had four reasons.
- **"A Refusal Stays a Refusal", the mark "reported":** the alert next to it marks a held repeat the same way. The mark means that nothing is left to send for this occurrence.
- **"Testing Integrity":** the rule sits in one private method and changes no route, setting or stored format. The reviewer compared it with the 1,000 real entries: four would stay instead of 996.

### Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author, 10:06 on 24 December. It passed the code and wanted no change. It compared the key with the stored list: 996 of 1,000 reports fall under four pairs of feature and reason, each word for word the same. It asked for three limits to be named: a new filing after a restart, a reason with a changing number, and the moment while a first filing is still under way.
