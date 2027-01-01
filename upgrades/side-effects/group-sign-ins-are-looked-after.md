# Side-Effects Review — Group: stopped sign-in repairs go on, and one owner mark can be checked

**Version / slug:** `group-sign-ins-are-looked-after`

**Change class:** capability — ladder: not applicable: one more read-only answer of a helper that is already installed, used by hand on the same computer, with no setting to switch, and the other member is a correction

1. **Harm, one per member:** (1) A repair that stopped, for example because its computer was busy, could stand still for days without another attempt, and nobody was asked for help. (2) A saved sign-in can carry the mark that it belongs to the owner alone. Checking that this mark is there showed more than needed. This was read in the program; nobody was seen to be harmed by it.
2. **Smallest change:** (1) The repair schedule that exists takes up temporary stops again, and another unresolved stop is told to a session of the agent once. LIVE: on with the installation, within the limits the owner has already set. (2) The helper that already reads the store answers for one exact name: is it there, and is it marked. If it cannot be sure, it says unknown. Each look is written down first. LIVE: on with the installation.
3. **Left out:** (1) The retry limit, the approvals and the choice to leave an account alone still apply. Each computer acts only on its own accounts. (2) Handing out an entry, the refusal without the message of the owner, the form of the marks and the list of names stay as they are. There is no new route, store, timer or setting.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| Follow up when a sign-in repair stops | group-sign-ins-are-looked-after.md | upgrades/side-effects/sign-ins-are-looked-after.eli16.md |
| The agent can check whether one exact saved sign-in is marked as the owner's own | group-sign-ins-are-looked-after.md | upgrades/side-effects/sign-ins-are-looked-after.eli16.md |

The members share no file. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** both look after the sign-ins an agent keeps: a stopped repair is taken up again, and the protection of one entry can be checked, and they are independent. One test run serves them, and each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; no member reads what another one writes.
- **Which setting removes it?** No new switch is needed; a session can be named as the reader of stopped repairs, and without it the local session gets the letter. No setting is added for the look at one mark.

## Side-effects questions

1. **Over-block:** If the account rules cannot be read and there is no reliable earlier reading, repairs pause until the rules can be read again. A computer without a store and a session without a conversation both get the answer unknown.
2. **Under-block:** If the server stops after an internal letter was accepted and before its receipt was saved, the agent may get that letter twice. After a failed delivery the next try waits at least fifteen minutes. A no counts for the spelling that was asked and says nothing about another name of the same thing. The check does not prove that the session still runs.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** The approvals stay as they are; an internal letter gives no permission to sign in. The answer opens nothing, allows nothing and uses up no message of the owner. See docs/signal-vs-authority.md.
5. **Interactions:** none between the members; they share no file. It uses the scan, the record of repairs and the message path between sessions that exist. It uses the rule that finds a mark, the reading of the store and the proof of a session, all of which exist.
6. **External surfaces:** One internal letter to a session of the same agent, and one line of reason on the account cards and in the subscription table; One more way to call a helper on the same computer; no page, no message and no route.
7. **Multi-machine posture:** Each computer acts only on its own accounts. The answer counts for the computer on which it is asked, and for no other.
8. **Rollback cost:** revert the commit, or one member's files. Before a revert, check for unresolved repairs and keep the accounts that are to be left alone that way; the revert brings back the earlier retries and reminders. The log of the looks may stay after a revert; nothing reads it by itself.

## Framework generality

The repair works for the accounts of every engine as before. The helper is a script on the computer and the same for every engine.

## Self-action

unbounded-self-action: no new timer or job is added.

## Tests

- Without the change exactly the 29 planned cases of 302 fail. With it all 26156 cases of the 622 named files pass, and none of them is skipped.
- Without the change exactly the nine planned cases of 19 fail. With it all 20929 cases of the 146 named files pass, and none is skipped.

## 6b. Operator-surface quality

The account cards and the subscription table are in the pictures. No page changes for the look at one mark.

## 6c. Delight the user

A sign-in no longer stays broken only because its computer was busy once.

The pictures come from a real browser with invented content.

The sign-in repair in Accounts and the subscription page, 390 and 1280 points wide:

- Before: upgrades/side-effects/shots/stopped-sign-in-repairs/before-390.png
- After: upgrades/side-effects/shots/stopped-sign-in-repairs/after-390.png

- Before: upgrades/side-effects/shots/stopped-sign-in-repairs/subscriptions-before-390.png
- After: upgrades/side-effects/shots/stopped-sign-in-repairs/subscriptions-after-390.png

- Before: upgrades/side-effects/shots/stopped-sign-in-repairs/before-1280.png
- After: upgrades/side-effects/shots/stopped-sign-in-repairs/after-1280.png

- Before: upgrades/side-effects/shots/stopped-sign-in-repairs/subscriptions-before-1280.png
- After: upgrades/side-effects/shots/stopped-sign-in-repairs/subscriptions-after-1280.png

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new timer or job is added. Each scan tries a letter at most once for a stop and writes the try down first; a failed letter waits at least fifteen minutes. The limit on repairs stays. Nothing acts by itself and nothing is asked again by a timer.

## Seen before

- **Searched:** see each member's section, by its author.
- **Found:** see each member's section, and what a comparison with every landed paper gives:
  - Follow up when a sign-in repair stops: 2026-12-31 #5757 "Group: a sign-in notice goes away once the account it names works again".
  - The agent can check whether one exact saved sign-in is marked as the owner's own: 2026-12-29 #5645 "A saved sign-in of the owner opens only on the message of the owner".
- **Differs:** The scan, the limits and the approvals existed already; what happens after a stop is new. The rule that finds a mark existed already; it can now be asked alone.

## Constitution check

Checked for each change by 31 December 2026 (two checks for the stopped sign-in repair; one check for the look at one mark), every run completed; every point is answered in the member's record: Two completed checks for the stopped sign-in repair with four questions each, all answered in the record, One completed check for the look at one mark with five points, all answered in the record.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

**Pictures reviewed (Grouping and Publishing, who did not build the change), each one opened:** upgrades/side-effects/shots/stopped-sign-in-repairs/before-390.png, upgrades/side-effects/shots/stopped-sign-in-repairs/after-390.png, upgrades/side-effects/shots/stopped-sign-in-repairs/subscriptions-before-390.png, upgrades/side-effects/shots/stopped-sign-in-repairs/subscriptions-after-390.png, upgrades/side-effects/shots/stopped-sign-in-repairs/before-1280.png, upgrades/side-effects/shots/stopped-sign-in-repairs/after-1280.png, upgrades/side-effects/shots/stopped-sign-in-repairs/subscriptions-before-1280.png, upgrades/side-effects/shots/stopped-sign-in-repairs/subscriptions-after-1280.png. Before, both accounts offer a repair that cannot run. After, one says "Left alone on purpose until the account holder has answered." and the other "Repairs are paused until the account rules can be read." At 390 points the cards show both sentences whole; the table of the subscription page cuts them off at its right edge and can be moved sideways. The data is made up.

## Member: Follow up when a sign-in repair stops

- **Harm:** A stopped sign-in repair could sit for days without another attempt or a request for help.
- **Smallest change:** Use the existing repair schedule for temporary stops and tell the agent about other unresolved stops.
- **Left out on purpose:** The retry limit, approval requirements and the choice to leave an account alone still apply. Each computer acts only on its own accounts.

### Summary of the change

A stopped sign-in repair can now try again later or ask your agent for help. You can see why a repair is paused in Accounts.

### Decision-point inventory

- If a repair may already have worked, wait for the attempt to finish. Try again only after a later rejection of the same sign-in and a fresh check of the existing rules.
- If the account rules cannot be read and there is no reliable earlier reading, repairs pause until the rules can be read again.
- If the server stops after the router accepts an internal message but before the server saves its receipt, the agent may get that message twice.

### 1. Over-block

If the account rules cannot be read and there is no reliable earlier reading, repairs pause until the rules can be read again.

### 2. Under-block

If the server stops after the router accepts an internal message but before the server saves its receipt, the agent may get that message twice.

### 3. Level-of-abstraction fit

Simplest sound route: The existing scan already knows the failed attempt and its account. Reusing it avoids a second scheduler. It checks current approval, account holds and any pending login before retrying. A verified recovery ends that repair. An unresolved stop can reach the agent through the existing message router. A working account token can settle the incident. It gives no credit toward the successful browser repairs required for unattended sign-in.

### Framework generality

The internal message goes to the configured session or the local fallback. The existing owner request remains separate. The handover grants no permission to sign in.

### 4. Signal and authority

The retry limit, approval requirements and the choice to leave an account alone still apply. Each computer acts only on its own accounts. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

If a repair may already have worked, wait for the attempt to finish. Try again only after a later rejection of the same sign-in and a fresh check of the existing rules.

### 5. Interactions

The retry limit, approval requirements and the choice to leave an account alone still apply. Each computer acts only on its own accounts.

### 6. External surfaces

Sign-in repair in Accounts, the subscription page and the internal session that looks after sign-ins.

### 6b. Operator-surface quality

Accounts keeps each reason with the computer it concerns. A held account offers no repair button on that computer.

### 6c. Delight the user

The Sign-in repair view separates a deliberate hold from a computer that cannot read its rules. Each appears beside the computer name. The pictures use invented accounts.

Before: upgrades/side-effects/shots/stopped-sign-in-repairs/before-390.png

After: upgrades/side-effects/shots/stopped-sign-in-repairs/after-390.png

Before: upgrades/side-effects/shots/stopped-sign-in-repairs/before-1280.png

After: upgrades/side-effects/shots/stopped-sign-in-repairs/after-1280.png

The subscription page shows the same two reasons. In Accounts at phone width, the repeated settings summaries can cut off the last words. The full explanations appear above them. On the narrow subscription page, the table extends past the right edge. Both account cards below it show the full reasons.

Before: upgrades/side-effects/shots/stopped-sign-in-repairs/subscriptions-before-390.png

After: upgrades/side-effects/shots/stopped-sign-in-repairs/subscriptions-after-390.png

Before: upgrades/side-effects/shots/stopped-sign-in-repairs/subscriptions-before-1280.png

After: upgrades/side-effects/shots/stopped-sign-in-repairs/subscriptions-after-1280.png

### 7. Multi-machine posture

An existing repair scan checks the current incident and the local account. It can schedule another attempt, record recovery or pass the reason to the configured session. It tries to send the internal message immediately. If delivery fails, the next eligible scan retries after at least fifteen minutes. This interval keeps a broken delivery from being tried at every scan. It was chosen without a timing study. Sign-in repairs continue on their own schedule.

### 8. Rollback cost

Reverting restores the earlier retry and reminder behavior. Check for unresolved repairs and keep any explicit account holds in force before reverting.

### Conclusion

If Accounts says a repair is paused, you can leave it alone. If a step needs you, use the sign-in request for that account. The cases cover a pending login, a later success or refusal, a replacement enrollment, a changed hold, a failed internal delivery and a restart. The page checks distinguish the same account on two computers.

### Class-Closure Declaration

`unbounded-self-action`: A verified sign-in can clear a stop for the matching account and computer. A later refusal after a token settled the repair triggers an internal message without reopening the old repair. A crash before the receipt is saved can lead to a duplicate.

### Evidence pointers

tests/unit/account-placement-exclusions.test.ts, tests/e2e/subscription-relogin-recovered-attention-alive.test.ts, tests/integration/subscription-relogin-blockers.test.ts, tests/unit/account-setup-token.test.ts, tests/unit/console-accounts.test.ts, tests/unit/console-auto-repair-model.test.ts, tests/unit/subscription-relogin-slow-retry.test.ts, tests/unit/subscription-relogin-store-login-method.test.ts, tests/unit/subscriptions-render.test.ts. The cases cover a pending login, a later success or refusal, a replacement enrollment, a changed hold, a failed internal delivery and a restart. The page checks distinguish the same account on two computers.

### Seen before

In the example, a repair stops on a busy computer. After a restart the scheduled attempt belongs to that computer alone. A pending login prevents another attempt.

### Constitution check

The first review on 31 December 2026 checked 113 standards and raised four questions.

1. The first internal message can go out immediately. A failure on the same stop waits at least fifteen minutes before another attempt. This limits repeated attempts on a broken route and can delay recovery if a session returns sooner. The interval is a design choice. It does not delay the repair scan or restrict manual action.
2. The repair record prevents an ordinary repeat after delivery is recorded. A crash between acceptance and saving the receipt can repeat the message. The release text now explains that limit.
3. Both account cards show the complete reason at phone width. The narrow subscription table initially cuts off the two reasons at its right edge. Horizontal scrolling reveals both reasons but moves the names out of view. The cards keep the names and explanations together.
4. The existing scan checks the account, enrollment, permission and pending login. Verified recovery closes the repair. An unresolved stop uses the existing internal message route and keeps its receipt across restarts. Adding a separate timer would duplicate the scan.

The second review on 31 December 2026 checked 113 standards and raised four questions about the revised text.

1. The minimum interval survives a restart. A different stop can be sent immediately. The same failed delivery may wait even after a session returns. The delay affects the automatic follow-up alone. An agent can act earlier.
2. Each eligible scan makes at most one delivery attempt per stop and records the attempt before sending. No retry loop runs within a scan. The interval stays fixed and the delivery path has no separate circuit breaker. If the route stays broken and the stop remains eligible, later scans can keep trying. A working route or a resolved incident ends those failed attempts.
3. The narrow table requires horizontal scrolling. At its right edge the first letter touches the edge and names have moved out of view. The reviewer checked the scrolled view and confirmed that the cards also display each name with the complete reason.
4. The review records the design choice below, including when to start, when to end and what bounds the action.

**simplestRobustRoute** — Reuse the repair scan to inspect the current stop. Respect the account hold and any pending login. End the repair on verified recovery. For a stop needing help, use the existing router and store the receipt. A new scheduler would repeat that work.

### Second-pass review

**Reviewer:** Identity and Security Levels, Token Pacing and Makeover

**Verdict:** PASS on the code in 1266091b. Identity reviewed the repair boundaries. Token Pacing reviewed which stops qualify and how the agent hears about them. Makeover reviewed the console changes. The implementation and its tests came from a separate builder.

The review covered a changed enrollment, a late refusal, an attempt with an uncertain result, a rule that leaves an account alone, and a failure after the router took an internal message. The repair runs on the affected computer. A receipt can help detect a failed delivery. A crash before it is saved can still repeat a message. The screen and package reviews are separate.

Identity checked the documentation carry to 30f08a9c. The only difference from the tested code is a review of related work and its digest in the assisted sign-in design. The additional files for the combined run remain listed separately. On a narrow display the machine summary can shorten a long reason. Opening the machine shows the complete sentence.

On 31 December 2026, Dashboard Makeover opened before-390.png, after-390.png, before-1280.png, after-1280.png, subscriptions-before-390.png, subscriptions-after-390.png, subscriptions-before-1280.png and subscriptions-after-1280.png. The main Accounts rows and the subscription cards showed both reasons at both widths. Neither offered a repair for a held account. The repeated settings lines shortened at phone width. The narrow subscription table cut both reasons at its right edge in the initial view.

Identity carried the code review to 826d4d9d on 31 December. The runtime now imports the shared framework name and uses it in the account check. Its value is identical to the earlier literal. The source and tests match 78e287a5. The design document retains the reviewed related work. No dashboard line changed between the screen review and this revision.

Identity reviewed the final test change on 31 December. Revision c138bf23 adds the field for accounts left alone to the expected list of log fields. The tests match 0d4027b0. Only the reviewed design document differs from 426144fa.

Dashboard Makeover approved the still images for c138bf23 on 31 December after opening an additional view of the narrow subscription table. Scrolling horizontally reveals both reasons. At the far right the first letter touches the edge and the account names scroll out of view. The cards below keep each name with its full explanation. This review covered invented data and still images only.

Tier 1. Runtime file: The subscription repair service, runtime, store and reminder, account rules and token checks, server wiring, Accounts and subscription views, agent guidance and the assisted sign-in design.. Test file: tests/unit/account-placement-exclusions.test.ts, tests/e2e/subscription-relogin-recovered-attention-alive.test.ts, tests/integration/subscription-relogin-blockers.test.ts, tests/unit/account-setup-token.test.ts, tests/unit/console-accounts.test.ts, tests/unit/console-auto-repair-model.test.ts, tests/unit/subscription-relogin-slow-retry.test.ts, tests/unit/subscription-relogin-store-login-method.test.ts, tests/unit/subscriptions-render.test.ts.

- **Harm removed.** A stopped sign-in repair could sit for days without another attempt or a request for help.
- **Smallest change.** Use the existing repair schedule for temporary stops and tell the agent about other unresolved stops.
- **Left out on purpose.** The retry limit, approval requirements and the choice to leave an account alone still apply. Each computer acts only on its own accounts.
- **Over-block and under-block.** If the server stops after the router accepts an internal message but before the server saves its receipt, the agent may get that message twice.
- **Failure.** If the account rules cannot be read and there is no reliable earlier reading, repairs pause until the rules can be read again.
- **Does the server wait?** The server continues serving requests between checks. The next repair scan uses the existing schedule.
- **Layer and authority.** The retry limit, approval requirements and the choice to leave an account alone still apply. Each computer acts only on its own accounts. See docs/signal-vs-authority.md.
- **Multi-machine posture.** An existing repair scan checks the current incident and the local account. It can schedule another attempt, record recovery or pass the reason to the configured session. It tries to send the internal message immediately. If delivery fails, the next eligible scan retries after at least fifteen minutes. This interval keeps a broken delivery from being tried at every scan. It was chosen without a timing study. Sign-in repairs continue on their own schedule.
- **External surfaces.** Sign-in repair in Accounts, the subscription page and the internal session that looks after sign-ins.
- **Rollback.** Reverting restores the earlier retry and reminder behavior. Check for unresolved repairs and keep any explicit account holds in force before reverting.
- LIVE: To be looked at after the installation: check one eligible retry and one internal handover in the repair record on each affected computer.

### Seen before

In the example, a repair stops on a busy computer. After a restart the scheduled attempt belongs to that computer alone. A pending login prevents another attempt.

### Constitution check

The first review on 31 December 2026 checked 113 standards and raised four questions.

1. The first internal message can go out immediately. A failure on the same stop waits at least fifteen minutes before another attempt. This limits repeated attempts on a broken route and can delay recovery if a session returns sooner. The interval is a design choice. It does not delay the repair scan or restrict manual action.
2. The repair record prevents an ordinary repeat after delivery is recorded. A crash between acceptance and saving the receipt can repeat the message. The release text now explains that limit.
3. Both account cards show the complete reason at phone width. The narrow subscription table initially cuts off the two reasons at its right edge. Horizontal scrolling reveals both reasons but moves the names out of view. The cards keep the names and explanations together.
4. The existing scan checks the account, enrollment, permission and pending login. Verified recovery closes the repair. An unresolved stop uses the existing internal message route and keeps its receipt across restarts. Adding a separate timer would duplicate the scan.

The second review on 31 December 2026 checked 113 standards and raised four questions about the revised text.

1. The minimum interval survives a restart. A different stop can be sent immediately. The same failed delivery may wait even after a session returns. The delay affects the automatic follow-up alone. An agent can act earlier.
2. Each eligible scan makes at most one delivery attempt per stop and records the attempt before sending. No retry loop runs within a scan. The interval stays fixed and the delivery path has no separate circuit breaker. If the route stays broken and the stop remains eligible, later scans can keep trying. A working route or a resolved incident ends those failed attempts.
3. The narrow table requires horizontal scrolling. At its right edge the first letter touches the edge and names have moved out of view. The reviewer checked the scrolled view and confirmed that the cards also display each name with the complete reason.
4. The review records the design choice below, including when to start, when to end and what bounds the action.

**simplestRobustRoute** — Reuse the repair scan to inspect the current stop. Respect the account hold and any pending login. End the repair on verified recovery. For a stop needing help, use the existing router and store the receipt. A new scheduler would repeat that work.

### Framework generality

The internal message goes to the configured session or the local fallback. The existing owner request remains separate. The handover grants no permission to sign in.

## Member: The agent can check whether one exact saved sign-in is marked as the owner's own

- **Harm:** a saved sign-in can carry the mark that it belongs to the owner alone. On 31 December 2026 the installed helper could only list all names or hand out an entry. Whoever wanted to make sure that the mark of one entry is there on a computer had to see more than the question needs. This was read in the program. Nobody was seen to be harmed by it.
- **Smallest change:** the helper that already reads the store answers for one exact name: is it there, and is it marked. If it cannot be sure, it says unknown. Each look is written down first.
- **Left out on purpose:** handing out an entry, the refusal without the owner's message, the record of used messages, the form of the marks and the list of names stay as they are. There is no new route, no new store, no timer and no setting.

### Summary of the change

src/templates/scripts/secret-get.mjs takes one exact name on its input and answers with two values or with unknown. The rule that finds a mark is now one function, used by the handing-out and by the new question. In the new question it is strict about marks that contradict each other.

### Decision-point inventory

One: is the answer certain. It is decided by exact comparison of the name and by reading both places completely. No judgment is involved.

### 1. Over-block

Unknown is the answer where nothing is certain: a missing store, two marks that contradict each other, or a session without its own proof.

### 2. Under-block

Somebody who may already ask for entries on this computer can find out name by name what is there. They could read the whole list before.

### 3. Level-of-abstraction fit

Simplest sound route: the one helper that already reads the store and already knows the marks.

### Framework generality

The helper is a script on the computer. It is the same for claude-code, codex-cli, gemini-cli and pi-cli.

### 4. Signal and authority

No new authority. The answer opens nothing, allows nothing and uses up no message of the owner. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The handing-out of an entry takes the same way as before and keeps its rule that the first mark found counts. Each update writes the helper anew on every computer, so agents that already run get it too. The sentence in their instructions is written anew at each update as well.

### 6. External surfaces

One more way to call a helper on the same computer. No page, no message and no route.

### 7. Multi-machine posture

The answer counts for the computer on which it is asked, and for no other. Entries and marks travel between the computers as before, so the same question can be asked on each of them.

### 8. Rollback cost

Revert the commit. The log may stay, nothing reads it by itself.

### Conclusion

Whether one entry is marked can be checked without seeing anything else, and an uncertain look is never taken for a no. One reading of the store and of the settings file for each question, and one short line in a log. No model call, no network and no timer.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. A question ends with one answer and one line in the log. Nothing repeats by itself.

### Evidence pointers

tests/unit/secret-get-plain-config-fallback.test.ts. One reading of the store and of the settings file for each question, and one short line in a log. No model call, no network and no timer.

### Seen before

- **Searched:** the helper, the script that sets the marks, the exchange between computers, the check of the owner's message, every place that calls the helper, earlier changes and open pull requests.
- **Found:** the rule that finds a mark stood only inside the handing-out of an entry, so it could not be asked alone.
- **Reused:** that same rule, the same reading of the store, and the proof every session already carries.
- **Not a repeat:** nine planned cases fail without the change, each because the helper refuses the question.
- **Honest limit:** a no counts for the spelling that was asked. It says nothing about another name of the same thing that nobody wrote down. The caller shows a signed session name and the local key. That does not prove that the session still runs. The log holds no names, but a short code made from the session name and the name of the computer, which somebody could guess by trying. So the helper gives no answer if other accounts can read the log. Windows has no such rule for files, and no claim is made there.

### Constitution check

One completed run on 31 December 2026 at 18:39 Pacific, 113 standards, five possible points, all answered.

- **Does the agent know of it (Agent Awareness)?** Right, and changed. One sentence about the check now stands in the instructions on the owner's own sign-ins. It says that the check is for maintenance on this computer only, and that `unknown` or no answer proves nothing. Identity and Security Levels gave the sentence.
- **Must somebody remember to ask (No Manual Work)?** The protection itself needs nobody: a marked entry stays closed without the owner's message, as before. The new question is for the moment when somebody wants to make sure that a mark is there. A timer that asks about all entries by itself would need a list of them, and that is what this change avoids.
- **Is there a path to maturity (Maturation Path)?** It is complete with the installation. It acts on nothing, so there is no practice mode that could show more than the cases do.
- **Who may ask when several people use one agent (An Instar Agent Always Serves a Team)?** Only a session of the agent itself, with its signed name and the local key. No page, route or phone of a team member reaches it. Such a session could read the whole list of names before. Now it can ask without the list.
- **Is it visible how often the answer is uncertain (Observability)?** Yes. The log holds one line for each look with its outcome: marked, unmarked, absent, unknown, invalid or denied. Counting them needs no further part.

### Second-pass review

**Reviewer:** Identity and Security Levels for the code and for who may ask. Claude Builder Two, who finished the change, read it as well. The code was written by another builder.

**Verdict:** CODE PASS by Identity and Security Levels on 31 December 2026, and confirmed after one line of a test had changed. It carries to the final form, which adds only one sentence to the instructions of the agents, in the words of Identity and Security Levels.

1. The first form was not passed. When the store opens with its second key, a report about it was printed before the look was written down. In this mode nothing but the answer leaves the helper now, and a case covers it.
2. The log is checked each time, not only when it is made. If other accounts on the computer can read it, there is no answer.
3. A valid proof under another session name is refused, with a case for it.
4. The proof is a signed session name and the matching local key. It does not show that the session still runs.
5. An exact no counts only for the name that was asked.
6. There is no claim about the privacy of the log on Windows, and that one case does not run there.
7. This is a reading of the code. The test runs are listed apart.

Tier 1. Runtime file: src/templates/scripts/secret-get.mjs, src/data/awareness/owner-only-sign-ins.md. Test file: tests/unit/secret-get-plain-config-fallback.test.ts.

- **Harm removed.** A saved sign-in can carry the mark that it belongs to the owner alone. On 31 December 2026 the installed helper could only list all names or hand out an entry. Whoever wanted to make sure that the mark of one entry is there on a computer had to see more than the question needs. This was read in the program. Nobody was seen to be harmed by it.
- **Smallest change.** The helper that already reads the store answers for one exact name: is it there, and is it marked. If it cannot be sure, it says unknown. Each look is written down first.
- **Left out on purpose.** Handing out an entry, the refusal without the owner's message, the record of used messages, the form of the marks and the list of names stay as they are. There is no new route, no new store, no timer and no setting.
- **Over-block and under-block.** Over-block: a computer without a store gets the answer unknown, also when the entry stands in the settings file. A session that was started without a conversation has no proof and gets unknown as well. Under-block: none known. The answer never holds a value or another name.
- **Failure.** A look that cannot be finished gives unknown. A look that cannot be written down privately gives no answer.
- **Does the server wait?** Nothing waits for it.
- **Layer and authority.** No new authority. The answer opens nothing, allows nothing and uses up no message of the owner. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The answer counts for the computer on which it is asked, and for no other. Entries and marks travel between the computers as before, so the same question can be asked on each of them.
- **External surfaces.** One more way to call a helper on the same computer. No page, no message and no route.
- **Rollback.** Revert the commit. The log may stay, nothing reads it by itself.
- LIVE: on with the installation.

### Seen before

- **Searched:** the helper, the script that sets the marks, the exchange between computers, the check of the owner's message, every place that calls the helper, earlier changes and open pull requests.
- **Found:** the rule that finds a mark stood only inside the handing-out of an entry, so it could not be asked alone.
- **Reused:** that same rule, the same reading of the store, and the proof every session already carries.
- **Not a repeat:** nine planned cases fail without the change, each because the helper refuses the question.
- **Honest limit:** a no counts for the spelling that was asked. It says nothing about another name of the same thing that nobody wrote down. The caller shows a signed session name and the local key. That does not prove that the session still runs. The log holds no names, but a short code made from the session name and the name of the computer, which somebody could guess by trying. So the helper gives no answer if other accounts can read the log. Windows has no such rule for files, and no claim is made there.

### Constitution check

One completed run on 31 December 2026 at 18:39 Pacific, 113 standards, five possible points, all answered.

- **Does the agent know of it (Agent Awareness)?** Right, and changed. One sentence about the check now stands in the instructions on the owner's own sign-ins. It says that the check is for maintenance on this computer only, and that `unknown` or no answer proves nothing. Identity and Security Levels gave the sentence.
- **Must somebody remember to ask (No Manual Work)?** The protection itself needs nobody: a marked entry stays closed without the owner's message, as before. The new question is for the moment when somebody wants to make sure that a mark is there. A timer that asks about all entries by itself would need a list of them, and that is what this change avoids.
- **Is there a path to maturity (Maturation Path)?** It is complete with the installation. It acts on nothing, so there is no practice mode that could show more than the cases do.
- **Who may ask when several people use one agent (An Instar Agent Always Serves a Team)?** Only a session of the agent itself, with its signed name and the local key. No page, route or phone of a team member reaches it. Such a session could read the whole list of names before. Now it can ask without the list.
- **Is it visible how often the answer is uncertain (Observability)?** Yes. The log holds one line for each look with its outcome: marked, unmarked, absent, unknown, invalid or denied. Counting them needs no further part.

### Framework generality

The helper is a script on the computer. It is the same for claude-code, codex-cli, gemini-cli and pi-cli.
