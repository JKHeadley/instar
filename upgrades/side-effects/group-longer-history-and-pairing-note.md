# Side-Effects Review — Group: long project histories stay readable, unfinished pairings are noted

**Version / slug:** `group-longer-history-and-pairing-note`

**Change class:** correction — corrects: observed: The complete reader of the project history refuses a history larger than 64 MiB, even when all its records can be read.; An accepted invitation between two agents stayed unfinished for about two months without a reminder. — surface: the history of projects that the agent and its Chief of Staff page read and the internal record that the agent reads

1. **Harm, one per member:** (1) The history of projects grows every day and is read as a whole. Above 64 MiB a complete read refuses, and then the agent and the Chief of Staff page count the history of every project as incomplete. (2) An invitation can expire before two agents finish pairing. Nothing told the agent, so one stayed unfinished for about two months, and the two agents kept asking for approval of single requests.
2. **Smallest change:** (1) The limit for a complete read of this one history is 128 MiB instead of 64, in the reader of the agent and on the page alike. LIVE: after the update the complete read is compared with the page, and the memory use of the first read is checked. (2) At the start and every six hours the computer that serves looks for accepted invitations that have waited at least three days and records one internal reminder for each. LIVE: the check starts with the updated server; no setting is needed.
3. **Left out:** (1) Every other store keeps its limit of 64 MiB. Nothing is removed from the history, no record is written differently, and the limit for each file of another computer stays. (2) The reminder sends no invitation, changes no level of trust and never writes to a person.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| The project overview stays available as the history grows | group-longer-history-and-pairing-note.md | upgrades/side-effects/longer-history-and-pairing-note.eli16.md |
| An internal reminder for a pairing between agents that was never finished | group-longer-history-and-pairing-note.md | upgrades/side-effects/longer-history-and-pairing-note.eli16.md |

The members share no file. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** both keep something from being lost without a word: the status of the projects, and an invitation that was never finished, and they are independent. One test run serves them, and each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; no member reads what another one writes.
- **Which setting removes it?** For the project history no setting is added. For the unfinished invitation no setting is added.

## Side-effects questions

1. **Over-block:** None: fewer reads refuse than before. The first read of a larger history can take more memory and time. None: the reminder holds nothing back. It can also name a pairing that is no longer wanted; the note asks the agent to check that first.
2. **Under-block:** The history keeps growing. Above 128 MiB the same refusal comes back, so folding old states together is a change of its own. A larger read needs more memory while it runs. There is one reminder for each acceptance. If nobody reads it, no second one follows, and a crash between two writes can lose it.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** Who may read or write the history stays as it was. The note gives no right and changes no level of trust. See docs/signal-vs-authority.md.
5. **Interactions:** none between the members; they share no file. Both readers take the limit from one place, so they cannot disagree about what is complete. It rides along with the look that already runs every six hours, and uses the record that the agent already reads.
6. **External surfaces:** The project part of the Chief of Staff page; An internal note for the agent; nothing goes to another agent or to a person.
7. **Multi-machine posture:** Each computer reads its own history and the copies of the others with the same limit. Only the computer that serves looks, and it reads its own open invitations.
8. **Rollback cost:** revert the commit, or one member's files. After a revert a history above 64 MiB is refused again; no stored data has to change. After a revert the notes stay and the older version ignores the mark; no stored data has to change.

## Framework generality

The history is read by the server and does not depend on the engine behind a session. The note is written by the server and is the same for every engine behind a session.

## Self-action

unbounded-self-action: no timer or job is added.

## Tests

- Without the change exactly two of 14 cases fail. With it all 21231 cases of the 260 named files pass; 2 more are switched off in main itself.
- Without the change exactly two of 13 cases fail. With it all 29445 cases of the 920 named files pass; 11 more are switched off in main itself.

## 6b. Operator-surface quality

No page changes for the project history. No page changes for the unfinished invitation.

## 6c. Delight the user

What was wrong or incomplete is right.

No visible change: no rendered screen differs.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No timer or job is added. No read is added; the same reads may go further. The look rides along with the existing six-hour check, and each acceptance gives one note at most.

## Seen before

- **Searched:** see each member's section, by its author.
- **Found:** see each member's section, and what a comparison with every landed paper gives:
  - The project overview stays available as the history grows: 2026-12-31 #5765 "Repeated project checks reuse unchanged journal files".
  - An internal reminder for a pairing between agents that was never finished: 2026-12-22 #4979 "Telegram pairing progress and results"; 2026-12-26 #5294 "Group: after an approval that could not be sent the question comes back with fresh buttons"; 2026-12-28 #5550 "A pairing invitation always gets its button".
- **Differs:** An earlier repair made repeated reads cheap; the limit itself stayed where it was. An expired invitation was already kept in the record; nothing pointed to it.

## Constitution check

Checked for each change by 31 December 2026 (one check for the project history; one check for the unfinished invitation), every run completed; every point is answered in the member's record: One completed check for the project history with three points, all answered in the record, One completed check for the unfinished invitation with four points, all answered in the record.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

## Member: The project overview stays available as the history grows

- **Harm:** Once project history passes 64 MiB, a complete read fails and the dashboard can lose its project overview.
- **Smallest change:** Raise the default local project history limit and the combined dashboard project budget to 128 MiB.
- **Left out on purpose:** History still grows. No records are compressed or removed. A single replicated file retains its separate 64 MiB limit.

### Summary of the change

Raise the default local project history limit and the combined dashboard project budget to 128 MiB.

### Decision-point inventory

The default depends on the journal kind. The dashboard compares the combined project size with the same limit before folding records.

### 1. Over-block

At exactly 128 MiB the size check permits a complete read. Above that it still refuses. Explicit smaller limits still apply.

### 2. Under-block

The larger budget does not waive file validation or the separate limit on one peer file.

### 3. Level-of-abstraction fit

Simplest sound route: share the project limit between the two readers and leave all writers unchanged.

### Framework generality

The same project records serve every conversation engine.

### 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

A restart rebuilds the cache from the original files. Equal judgments on opposite sides of a delivery still have distinct turn times and receipts.

### 6. External surfaces

The existing project overview can include a larger history. Its layout and controls stay the same.

### 7. Multi-machine posture

Each server applies its own limit. During a rolling update an older server can still report an incomplete history above its old limit.

### 8. Rollback cost

Revert the commit. No migration or state repair.

### Conclusion

This gives project history more room while preserving the evidence used to decide when to resume work. Two tests simulate file sizes at the boundary. They check the local history and the combined dashboard input separately.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. Reading a history does not start work or schedule another read.

### Evidence pointers

tests/unit/ChiefOfStaffDashboardJournal.test.ts, tests/unit/CoherenceJournal-read-complete.test.ts. Two tests simulate file sizes at the boundary. They check the local history and the combined dashboard input separately.

### Seen before

The local reader sums the current file and archives. The dashboard adds the local and replicated project files before reading. Both checks used a 64 MiB ceiling.

### Constitution check

One completed run on 31 December 2026 at 18:46 Pacific checked 113 standards and raised three questions.

Judgment Within Floors. The reader loads a complete history into memory. An unlimited read can exhaust that memory. The new 128 MiB budget bounds input size, and parsed records can take more space. It is a larger allowance for projects, not a measured memory guarantee. A smaller limit given by a caller still applies. The dashboard shares its allowance between local and replicated project history. A single replicated file still has a separate 64 MiB limit.

Rule 24. History continues to grow. The change buys time to introduce checkpoints. Removing apparently repeated records now could change the result after a restart because a later turn can fall on the other side of a delivery. The reader still reports incomplete history when the larger budget runs out. All records stay available to an older reader within its previous limit.

Rule 70. The two boundary tests simulate file sizes. They check the comparisons at the upper limit and the first byte over it. A separate trial ran once on each version using thirteen temporary files containing 65 MiB of invented project history. The old reader returned 960 of 1,040 entries and reported incomplete history. The new reader returned all 1,040 entries and the dashboard input included the project. None of these checks measures a screen in a running installation.

### Second-pass review

**Reviewer:** Project Momentum reviewed both project readers and the boundary tests on 31 December 2026.

**Verdict:** PASS on the code. The reviewer compared all four files across the original and carried versions. The local reader still checks a smaller caller limit when it reuses a result. The dashboard counts both local and replicated input, while a single replicated file retains its own 64 MiB limit.

The reviewer did not run tests. A separate trial on thirteen temporary files checked the reader and the dashboard input. It did not open a live page.

Tier 1. Runtime file: src/core/ChiefOfStaffDashboardJournal.ts, src/core/CoherenceJournal.ts. Test file: tests/unit/ChiefOfStaffDashboardJournal.test.ts, tests/unit/CoherenceJournal-read-complete.test.ts.

- **Harm removed.** Once project history passes 64 MiB, a complete read fails and the dashboard can lose its project overview.
- **Smallest change.** Raise the default local project history limit and the combined dashboard project budget to 128 MiB.
- **Left out on purpose.** History still grows. No records are compressed or removed. A single replicated file retains its separate 64 MiB limit.
- **Over-block and under-block.** Reading and retaining larger files can take more memory and time. The byte limit covers file input only.
- **Failure.** An unreadable or oversized history still produces an incomplete result. Reverting restores the earlier ceiling and can hide the overview again.
- **Does the server wait?** The first read may take longer as the history grows. No extra request or retry is introduced.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each server applies its own limit. During a rolling update an older server can still report an incomplete history above its old limit.
- **External surfaces.** The existing project overview can include a larger history. Its layout and controls stay the same.
- **Rollback.** Revert the commit. No migration or state repair.
- LIVE: Compare the complete local project read with the dashboard after the update and check memory use on the first read.

### Seen before

The local reader sums the current file and archives. The dashboard adds the local and replicated project files before reading. Both checks used a 64 MiB ceiling.

### Constitution check

One completed run on 31 December 2026 at 18:46 Pacific checked 113 standards and raised three questions.

Judgment Within Floors. The reader loads a complete history into memory. An unlimited read can exhaust that memory. The new 128 MiB budget bounds input size, and parsed records can take more space. It is a larger allowance for projects, not a measured memory guarantee. A smaller limit given by a caller still applies. The dashboard shares its allowance between local and replicated project history. A single replicated file still has a separate 64 MiB limit.

Rule 24. History continues to grow. The change buys time to introduce checkpoints. Removing apparently repeated records now could change the result after a restart because a later turn can fall on the other side of a delivery. The reader still reports incomplete history when the larger budget runs out. All records stay available to an older reader within its previous limit.

Rule 70. The two boundary tests simulate file sizes. They check the comparisons at the upper limit and the first byte over it. A separate trial ran once on each version using thirteen temporary files containing 65 MiB of invented project history. The old reader returned 960 of 1,040 entries and reported incomplete history. The new reader returned all 1,040 entries and the dashboard input included the project. None of these checks measures a screen in a running installation.

### Framework generality

The same project records serve every conversation engine.

## Member: An internal reminder for a pairing between agents that was never finished

- **Harm:** An accepted invitation stayed unfinished for about two months. The two agents kept asking for individual approvals.
- **Smallest change:** At startup and every six hours, the serving machine checks for accepted invitations that have waited at least three days. It records one internal reminder per acceptance.
- **Left out on purpose:** The reminder sends no invitation, changes no trust level and never contacts a person.

### Summary of the change

The trust manager saves the acceptance timestamp as a claim before writing the note. It checks the serving role again for each eligible invitation.

### Decision-point inventory

The note asks the agent to handle waiting messages first and check for an open invitation. The usual approval rules still apply.

### 1. Over-block

Missing dates leave an invitation without a reminder. The check cannot pause or refuse a pairing.

### 2. Under-block

One saved claim prevents another note on restart. Several sessions can see the note. It cannot enforce a single subsequent invitation.

### 3. Level-of-abstraction fit

Simplest sound route: The trust manager already knows when the invitation was accepted, paused or verified.

### Framework generality

The server writes the note to the shared ledger independently of which model or client is running.

### 4. Signal and authority

The note is an observation. It gives no authority to send another invitation. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The existing server housekeeping loop starts the check. Pairing verification and replication keep their existing rules.

### 6. External surfaces

Only the internal ledger gains a note. No message goes to a person or another agent.

### 7. Multi-machine posture

Only the serving machine checks its local invitations. Other machines receive verified results. A pending invitation waits if its machine stops serving. Independent manual copies of a pending profile have no shared duplicate check.

### 8. Rollback cost

Revert the change and restart the server. Existing notes remain. The earlier code ignores the reminder timestamp.

### Conclusion

The change corrects a missing reminder while leaving the pairing decision with the owner. One case cannot run without the change because the function it tests is new. One fails on its assertion because the ledger stays empty. Only the empty ledger demonstrates the original behavior.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. The only automatic action is a local note, limited to one claim per acceptance.

### Evidence pointers

tests/e2e/threadline-verified-pairing-alive.test.ts. One case cannot run without the change because the function it tests is new. One fails on its assertion because the ledger stays empty. Only the empty ledger demonstrates the original behavior.

### Seen before

The existing pairing record supplies the acceptance time. The verification process already records completed pairings. The shared ledger already carries internal notes across restarts.

### Constitution check

On December 31 the review checked 113 standards and raised four questions.

1. Timing. The observed delay was about two months. Three days is the requested threshold for a reminder. The existing six-hour check can add up to six hours while the server runs normally. Neither interval delays an incoming message or a pairing decision. We have no evidence that this is the best interval.
2. Follow-through. The note records an unfinished invitation. A person still decides whether to proceed. Reading the note and finishing the pairing are separate outcomes. The same acceptance produces no further reminder if the first goes unread.
3. Interrupted writes. The server saves the claim first so a second check sees it. A reported append failure releases the claim and attempts to save that change. A crash between saves can lose the reminder. The record names this limitation.
4. Multiple computers. The serving computer uses its own pending invitation because the existing exchange carries verified pairings. Sharing pending invitations would expand what the exchange sends. A change of serving computer can delay the reminder indefinitely. Independent copies can each produce a note.

### Second-pass review

**Reviewer:** No Security Stalls, independent code reading on December 30.
**Verdict:** PASS on v2. The reviewer checked the durable claim, release on a failed append, serving role and replication. The server call was reviewed by reading only. Identity compared the subsequent reminder wording, matching assertion and save failure comment. On December 31 Identity compared the release patch with the reviewed patch. The changes to the server, trust manager and lifecycle test match. The server lines moved with the release base.

Tier 1. Runtime file: src/threadline/AgentTrustManager.ts and src/commands/server.ts. Test file: tests/e2e/threadline-verified-pairing-alive.test.ts.

- **Harm removed.** An accepted invitation stayed unfinished for about two months. The two agents kept asking for individual approvals.
- **Smallest change.** At startup and every six hours, the serving machine checks for accepted invitations that have waited at least three days. It records one internal reminder per acceptance.
- **Left out on purpose.** The reminder sends no invitation, changes no trust level and never contacts a person.
- **Over-block and under-block.** The check skips paused, completed and undated invitations. It also skips unreadable dates.
- **Failure.** A crash after saving the claim but before writing the note can lose that reminder. If the ledger reports a failed append, the server clears the claim and tries to save that change for the next check.
- **Does the server wait?** The server starts the check without waiting for the ledger. It uses the existing six-hour schedule.
- **Layer and authority.** The note is an observation. It gives no authority to send another invitation. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Only the serving machine checks its local invitations. Other machines receive verified results. A pending invitation waits if its machine stops serving. Independent manual copies of a pending profile have no shared duplicate check.
- **External surfaces.** Only the internal ledger gains a note. No message goes to a person or another agent.
- **Rollback.** Revert the change and restart the server. Existing notes remain. The earlier code ignores the reminder timestamp.
- LIVE: The check starts with the updated server. No setting is required.

### Seen before

The existing pairing record supplies the acceptance time. The verification process already records completed pairings. The shared ledger already carries internal notes across restarts.

### Constitution check

On December 31 the review checked 113 standards and raised four questions.

1. Timing. The observed delay was about two months. Three days is the requested threshold for a reminder. The existing six-hour check can add up to six hours while the server runs normally. Neither interval delays an incoming message or a pairing decision. We have no evidence that this is the best interval.
2. Follow-through. The note records an unfinished invitation. A person still decides whether to proceed. Reading the note and finishing the pairing are separate outcomes. The same acceptance produces no further reminder if the first goes unread.
3. Interrupted writes. The server saves the claim first so a second check sees it. A reported append failure releases the claim and attempts to save that change. A crash between saves can lose the reminder. The record names this limitation.
4. Multiple computers. The serving computer uses its own pending invitation because the existing exchange carries verified pairings. Sharing pending invitations would expand what the exchange sends. A change of serving computer can delay the reminder indefinitely. Independent copies can each produce a note.

### Framework generality

The server writes the note to the shared ledger independently of which model or client is running.
