# Side-Effects Review — Group: updates name a decision first, and the quota forecast survives early resets

**Version / slug:** `group-decisions-up-front-and-a-steady-forecast`

**Change class:** correction — corrects: observed: A progress report can bury a request below a reassuring opening.; On 31 December 2026 five of six accounts showed no weekly forecast, because several early resets in one week had each moved the end of the week by some hours. — surface: opening guidance in the shared message clause and the messaging guide and the weekly forecast in the answer of GET /quota-pacing

1. **Harm, one per member:** (1) A reader who sees only the first line on a phone can miss a decision and leave the work waiting. (2) The forecast took every such move for a sign that the end of the week keeps creeping, and after more than three of them it gave up, for up to a whole week.
2. **Smallest change:** (1) The message guide and the instructions agents read when starting work share one opening rule. LIVE: the installed wording is checked, then requests are sampled to count how often the reader first learns of a decision after the second sentence. (2) A move of the end of the week that comes together with a drop of more than 2 points counts as an early reset: a new stretch of readings begins, and the move is not counted as creeping. LIVE: after the installation the ordering session looks whether each account with several early resets has a forecast again.
3. **Left out:** (1) Delivery, approval buttons, routing and message review stay as they are. An automatic hint failed its trial and is not part of this. (2) An end of the week that keeps moving without a drop still gives no forecast. The limits of 2 points and 3 moves stay. No account is chosen or changed by this, and nothing is spent.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| The writing guide asks agents to name any decision in the first sentence | group-decisions-up-front-and-a-steady-forecast.md | upgrades/side-effects/decisions-up-front-and-a-steady-forecast.eli16.md |
| The quota forecast keeps working after several early resets | group-decisions-up-front-and-a-steady-forecast.md | upgrades/side-effects/decisions-up-front-and-a-steady-forecast.eli16.md |

The members share no file. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** each lets a reader see in time what matters, a decision or the state of an account, and they share no file, and they are independent. One test run serves them, and each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; no member reads what another one writes.
- **Which setting removes it?** For the writing guide no setting is added. For the forecast no setting is added.

## Side-effects questions

1. **Over-block:** None. No message is held by the guidance. None. The forecast is given in more cases than before, apart from the first half day after an early reset.
2. **Under-block:** An agent can still put a request too late. An older full instruction file has the rule in its guide only. An early reset that comes when 2 points or less were used still counts as a move without a drop. More than three of those in one week take the forecast away, as before.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** The guidance gives nobody a new right. The forecast is a reading, and nothing acts on it. See docs/signal-vs-authority.md.
5. **Interactions:** none between the members; they share no file. The question section stays at the end of a message, so the answer buttons keep working. The slopes and the forecast use the new stretch. The borders between weeks and the choice between computers are untouched.
6. **External surfaces:** Agent writing instructions and the messaging reference; The answer of GET /quota-pacing; its fields are the same.
7. **Multi-machine posture:** Each installation refreshes its own guide during the usual update. Each computer cuts its own readings into weeks; an older version elsewhere keeps the old behaviour for its own readings until it is updated.
8. **Rollback cost:** revert the commit, or one member's files. Before going back to an older version, save a copy of the messaging reference; the older version can remove a note that stands behind the guide without a heading of its own. After a revert several early resets take the forecast away again. Nothing is stored.

## Framework generality

The same writing guide serves every engine. The rule is the same for every program whose accounts are read.

## Self-action

unbounded-self-action: no timer or job is added.

## Tests

- Without the change exactly the three planned cases of 56 fail. With it all 19036 cases of the 120 named files pass, none skipped.
- Without the change exactly the one planned case of 60 fails. With it all 18999 cases of the 124 named files pass, none skipped.

## 6b. Operator-surface quality

No page changes for the writing guide. No page changes for the forecast.

## 6c. Delight the user

What was wrong or incomplete is right.

No visible change: no rendered screen differs.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No timer or job is added. The writing guide adds no job. The forecast adds no loop, timer or retry.

## Seen before

- **Searched:** see each member's section, by its author.
- **Found:** see each member's section, and what a comparison with every landed paper gives:
  - The writing guide asks agents to name any decision in the first sentence: 2026-12-28 #5579 "Keep heading and list guidance in the installed messaging guide"; 2026-12-27 #5405 "The guide for agents describes the notice about a quiet session as it is"; 2026-12-27 #5524 "A short reminder points to the messaging guide when needed".
  - The quota forecast keeps working after several early resets: 2026-12-31 #5745 "The quota forecast uses the computer that knows an account longest"; 2026-12-27 #5446 "The weekly forecast never mixes two weeks"; 2026-12-28 #5618 "The check of the usage forecast stays the same on every computer".
- **Differs:** The guide asked for a readable message but left room for a request that appears only at the end. A drop already counted as an early reset, but only when the end of the week stayed where it was.

## Constitution check

Checked for each change by 31 December 2026 (one check for the writing guide; one check for the forecast), every run completed; every point is answered in the member's record: One completed check for the writing guide with two points, both answered in the record, One completed check for the forecast with five points, all answered in the record.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

## Member: The writing guide asks agents to name any decision in the first sentence

- **Harm:** a reader who sees only the first line can miss a decision and leave the work waiting.
- **Smallest change:** share one opening rule between the message guide and the instructions agents read when starting work.
- **Left out on purpose:** Delivery, approval buttons, routing and message review stay as they are.

### Summary of the change

UPDATE_OPENING supplies the shared clause and the writing guide. The updater recognises three earlier guide variants. The reference layout rebuilds the shared clause. Older full instruction files receive the guide update only.

### Decision-point inventory

The updater replaces recognised wording once and preserves surrounding notes.

### 1. Over-block

No message is held by the guidance.

### 2. Under-block

An agent can still put a request too late.

### 3. Level-of-abstraction fit

Simplest sound route: the generated writing guide and shared instructions.

### Framework generality

The same writing guide serves claude-code, codex-cli and gemini-cli.

### 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The existing question section stays at the end so answer buttons keep working.

### 6. External surfaces

Agent writing instructions and the messaging reference.

### 7. Multi-machine posture

Each installation refreshes its own guide during the usual update.

### 8. Rollback cost

Before going back to an older version, save a copy of the messaging reference; the older version can remove a note that stands behind the guide without a heading of its own. Then revert the commit.

### Conclusion

Fresh and updated installations can teach the same opening rule. Its effect on real messages needs observation. Check the installed wording, then sample requests and count how often the reader first learns of a decision after sentence two.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new message data is collected. Check the installed guide and sample requests after release.

### Evidence pointers

tests/unit/claude-md-reference-layout.test.ts, tests/integration/claude-md-reference-layout-migration.test.ts and tests/e2e/claude-md-reference-layout-init-lifecycle.test.ts. Check the installed wording, then sample requests and count how often the reader first learns of a decision after sentence two.

### Seen before

- **Searched:** Shared instructions, the phone writing guide and its update path.
- **Found:** The guide covered readability but left room for a request to appear only at the end. A trial of an automatic hint failed because it also flagged a clear opening.
- **Decision:** Ship writing guidance only. Leave the hint out.

### Constitution check

Constitution check run on December 31, 2026 against 113 standards. Two possible violations were reviewed.

- Migration parity. Both new and previously installed agents get the rule in the messaging guide. The migration test checks an older full instruction file and preserves its other sections. Only installations using the reference layout also rebuild the shared instruction block. A legacy full file has the rule in its guide only. Replacing custom instructions would risk losing local edits.
- Observation. The assigned review records the installed version, period, sample size and count of late requests on January 6 and 13. Each sample contains up to 20 messages that ask for action. A count before installation gives a baseline. Closure requires at least ten requests overall and a reading after installation. A rate over ten percent calls for another trial. No automatic hint ships here.

### Second-pass review

**Reviewer:** Constitutional Alignment. Design Standards recorded the independent reading.

**Verdict:** PASS on the code by inspection on December 31, 2026 at aaca34930eaa7ba0e919243e73bae31cd2a6f425.

One source supplies both texts. Three earlier guide forms update in order without duplicating correction advice. Surrounding notes and line endings survive. The current version is stable. The shorter instruction about saying something once is no longer explicit. The reader found no required change. The separate test run checks remaining instruction space. Package review follows separately.

Tier 1. Runtime file: src/scaffold/messagingGuide.ts and src/scaffold/templates.ts. Test file: tests/unit/claude-md-reference-layout.test.ts, tests/integration/claude-md-reference-layout-migration.test.ts and tests/e2e/claude-md-reference-layout-init-lifecycle.test.ts.

- **Harm removed.** A reader who sees only the first line can miss a decision and leave the work waiting.
- **Smallest change.** Share one opening rule between the message guide and the instructions agents read when starting work.
- **Left out on purpose.** Delivery, approval buttons, routing and message review stay as they are.
- **Over-block and under-block.** An agent could repeat the whole question. The opening names the decision and the final section holds the choices.
- **Failure.** A custom rewrite may not match a known paragraph and may retain earlier wording.
- **Does the server wait?** No added step at send time.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each installation refreshes its own guide during the usual update.
- **External surfaces.** Agent writing instructions and the messaging reference.
- **Rollback.** Before going back to an older version, save a copy of the messaging reference; the older version can remove a note that stands behind the guide without a heading of its own. Then revert the commit.
- LIVE: To be looked at after the installation: check the writing guide and sample real requests for decisions that first appear after sentence two.

### Seen before

- **Searched:** Shared instructions, the phone writing guide and its update path.
- **Found:** The guide covered readability but left room for a request to appear only at the end. A trial of an automatic hint failed because it also flagged a clear opening.
- **Decision:** Ship writing guidance only. Leave the hint out.

### Constitution check

Constitution check run on December 31, 2026 against 113 standards. Two possible violations were reviewed.

- Migration parity. Both new and previously installed agents get the rule in the messaging guide. The migration test checks an older full instruction file and preserves its other sections. Only installations using the reference layout also rebuild the shared instruction block. A legacy full file has the rule in its guide only. Replacing custom instructions would risk losing local edits.
- Observation. The assigned review records the installed version, period, sample size and count of late requests on January 6 and 13. Each sample contains up to 20 messages that ask for action. A count before installation gives a baseline. Closure requires at least ten requests overall and a reading after installation. A rate over ten percent calls for another trial. No automatic hint ships here.

### Framework generality

The same writing guide serves claude-code, codex-cli and gemini-cli.

## Member: The quota forecast keeps working after several early resets

- **Harm:** A provider can reset a weekly limit early. The used amount falls to zero and the end of the week moves on by some hours, often by about a day. The forecast took every such move for a sign that the end of the week keeps creeping, and after more than three of them it gave up with "this provider's window doesn't behave like a fixed week". Several early resets in a row therefore took the forecast away, for up to a whole week.
- **Smallest change:** a move of the week's end that comes together with a drop of more than 2 points counts as an early reset: a new stretch of readings begins, and the move is not counted as creeping.
- **Left out on purpose:** A week's end that keeps moving without a drop still gives no forecast. The limits of 2 points and 3 moves stay as they are. A move by more than half a week begins a new week, as before. No account is chosen or changed by this, nothing is spent, and no setting is added.

### Summary of the change

segmentWindow in quotaPacing.ts counts a forward move of the reset time only when the used amount did not drop by more than 2 points with it. The drop itself now begins a new rate segment whether or not the reset time moved. Before, that needed an unchanged reset time, so the readings before and after an early reset stayed in one segment.

### Decision-point inventory

Where a new stretch of readings begins, and what counts as a creeping week. The code decides both from the used amount and the reset time.

### 1. Over-block

None. The forecast is given in more cases than before, never in fewer, apart from the first half day after an early reset.

### 2. Under-block

An early reset that comes when 2 points or less were used still counts as a move without a drop. More than three of those in one week would take the forecast away as before.

### 3. Level-of-abstraction fit

Simplest sound route: This function is the only place that sees the readings of one account in their order.

### Framework generality

The rule is the same for every program whose accounts are read.

### 4. Signal and authority

No authority. The forecast is a reading; nothing acts on it. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No model call is added.

### 5. Interactions

The slopes and the forecast use the stretch chosen here. The check of past forecasts uses the weeks, whose borders do not change. The choice between computers comes later and is untouched.

### 6. External surfaces

The answer of GET /quota-pacing. Its fields are the same; an account that showed no forecast can show one.

### 7. Multi-machine posture

Each computer cuts its own readings into weeks and sends the result. An older version on another computer keeps the old behaviour for its own readings until it is updated; the fields are the same.

### 8. Rollback cost

Revert the commit. Several early resets take the forecast away again.

### Conclusion

An early reset is recognised by both of its signs, and a creeping week still gives no forecast. The case uses invented readings. Before the change was written, the same lines were also tried on the real saved readings of all affected accounts: without them every week was judged to be creeping, with them none, and each forecast began at the last early reset. To be looked at after the installation: the ordering session looks whether each account that had several early resets has a forecast again.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. Nothing is stored and nothing is repeated.

### Evidence pointers

tests/unit/quota-pacing.test.ts. The case uses invented readings. Before the change was written, the same lines were also tried on the real saved readings of all affected accounts: without them every week was judged to be creeping, with them none, and each forecast began at the last early reset. To be looked at after the installation: the ordering session looks whether each account that had several early resets has a forecast again.

### Seen before

- **Searched:** the function that cuts readings into weeks, everything that uses its result, the design page of the forecast, and open changes.
- **Found:** the code already treats a drop as an early reset, but only when the end of the week stays where it was. The case where both change was counted as creeping.
- **Used again:** the existing limit of 2 points for a drop. The separation of two weeks and the choice between computers are untouched.

### Constitution check

One completed run on 31 December 2026 at 15:29 Pacific, 113 standards. It raised five points. One led to a clearer text:

- **The fault is only checked with invented readings (Bug-Fix Evidence Bar):** the text was incomplete. The lines of the repair had been tried on the real saved readings of the affected accounts before the change was written: without them every week counted as creeping, with them none. The section on measuring now says so. The look after the installation stays as a second check.

Four are about fixed limits in a calculation (Judgment Within Floors) and are kept. None of these limits is new or changed here, and none stops, slows or refuses any work; each only decides whether a forecast is shown:

- **The drop of more than 2 points:** readings are whole numbers from two sources, so a difference of 1 is noise. The limit is an existing starting value. A very small early reset is still missed, and the paper says so.
- **More than three moves without a drop:** unchanged. This change makes the rule apply less often, because a move with a drop no longer counts.
- **Half a week for the border between two weeks:** unchanged.
- **Half a day of readings before a forecast:** unchanged. Until then the answer says that there are not enough readings, which is true.

### Second-pass review

**Reviewer:** echo-token-pacing, on 31 December 2026. It found the fault and proposed these lines, so this is the author's own check and not an independent reading. Source and package are read by another session.

**Verdict:** PASS on the code

1. The reviewer read the whole function that cuts readings into weeks, the forecast of one window and the places that use the result.
2. The new case has four moves of the week's end, one more than the limit, so it fails without the repair for the right reason. With the repair the readings begin at the last reset.
3. The older case for a week's end that creeps without a drop is unchanged and still gives no forecast.
4. A drop together with a week's end that moves back, as an old reading in between can cause, now also begins a new stretch. That only shortens the stretch.
5. The borders between weeks, the check of past forecasts and the choice between computers are untouched.
6. Check finding on stopping, slowing or asking: none.
7. The reviewer ran no tests of the change. The test runs, the type check and the code rules are listed apart.

Tier 1. Runtime file: src/monitoring/quotaPacing.ts. Test file: tests/unit/quota-pacing.test.ts.

- **Harm removed.** A provider can reset a weekly limit early. The used amount falls to zero and the end of the week moves on by some hours, often by about a day. The forecast took every such move for a sign that the end of the week keeps creeping, and after more than three of them it gave up with "this provider's window doesn't behave like a fixed week". Several early resets in a row therefore took the forecast away, for up to a whole week.
- **Smallest change.** A move of the week's end that comes together with a drop of more than 2 points counts as an early reset: a new stretch of readings begins, and the move is not counted as creeping.
- **Left out on purpose.** A week's end that keeps moving without a drop still gives no forecast. The limits of 2 points and 3 moves stay as they are. A move by more than half a week begins a new week, as before. No account is chosen or changed by this, nothing is spent, and no setting is added.
- **Over-block and under-block.** After an early reset there are few readings at first, so the forecast says "not enough readings" until half a day of readings is there. That is true and passes by itself.
- **Failure.** If a single old reading arrives in between, the next good one can start a new stretch. The stretch is then shorter and the forecast can say "not enough readings"; it never shows a false drop as progress.
- **Does the server wait?** No. It is one comparison per reading in rows that are already in memory.
- **Layer and authority.** No authority. The forecast is a reading; nothing acts on it. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each computer cuts its own readings into weeks and sends the result. An older version on another computer keeps the old behaviour for its own readings until it is updated; the fields are the same.
- **External surfaces.** The answer of GET /quota-pacing. Its fields are the same; an account that showed no forecast can show one.
- **Rollback.** Revert the commit. Several early resets take the forecast away again.
- LIVE: on with the installation

### Seen before

- **Searched:** the function that cuts readings into weeks, everything that uses its result, the design page of the forecast, and open changes.
- **Found:** the code already treats a drop as an early reset, but only when the end of the week stays where it was. The case where both change was counted as creeping.
- **Used again:** the existing limit of 2 points for a drop. The separation of two weeks and the choice between computers are untouched.

### Constitution check

One completed run on 31 December 2026 at 15:29 Pacific, 113 standards. It raised five points. One led to a clearer text:

- **The fault is only checked with invented readings (Bug-Fix Evidence Bar):** the text was incomplete. The lines of the repair had been tried on the real saved readings of the affected accounts before the change was written: without them every week counted as creeping, with them none. The section on measuring now says so. The look after the installation stays as a second check.

Four are about fixed limits in a calculation (Judgment Within Floors) and are kept. None of these limits is new or changed here, and none stops, slows or refuses any work; each only decides whether a forecast is shown:

- **The drop of more than 2 points:** readings are whole numbers from two sources, so a difference of 1 is noise. The limit is an existing starting value. A very small early reset is still missed, and the paper says so.
- **More than three moves without a drop:** unchanged. This change makes the rule apply less often, because a move with a drop no longer counts.
- **Half a week for the border between two weeks:** unchanged.
- **Half a day of readings before a forecast:** unchanged. Until then the answer says that there are not enough readings, which is true.

### Framework generality

The rule is the same for every program whose accounts are read.
