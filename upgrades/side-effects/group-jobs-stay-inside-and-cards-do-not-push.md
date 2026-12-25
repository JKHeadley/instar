# Side-Effects Review — Group: jobs stay inside, the server returns sooner, logins renew and cards do not push

**Version / slug:** `group-jobs-stay-inside-and-cards-do-not-push`

**Change class:** correction — corrects: observed: on 25 December 2026 a Codex 0.180.0 job started with the options Instar uses made a file outside its sandbox in 3 of 3 runs; two reports of 22 and 24 December 2026 (62db09a9, abffc83d) that a dead server was started again only after 67 to 373 seconds, because one answer of tmux was not known; five of five project confirmations on 25 December 2026 labeled directions as Recommended and filled only Not yet, suggesting an answer the agent had not chosen; one signed-in account on one machine had no usage reading for more than a day, while other machines read the same account — surface: background jobs on Codex and the supervisor of the server and project cards on the dashboard Work board and the reading of how much of an account is used

1. **Harm, one per member:** (1) Codex 0.180.0 approves requests to leave the sandbox by itself in background runs. A job started with the options Instar uses made a file outside its sandbox in 3 of 3 runs; with 0.177.3 it was 0 of 3. Version 0.180.0 is not installed yet; its installation waits for this change. (2) A supervisor starts the server again when it has ended, and asks tmux whether its session is still there. When it had been the last session, tmux answers with a sentence that the supervisor did not know. So it waited for slower checks: 67 to 373 seconds instead of about 12. (3) On 25 December 2026 all five open project confirmations put the heading Recommended over plain directions and filled only the button Not yet. That looked like advice to wait, which no agent had given. (4) The server reads for each account how much of its allowance is used. For an expired login the provider can answer with code 429, too many requests, instead of 401, not signed in, and the server renewed a login only after 401. So one account had no reading for more than a day, and every read was refused.
2. **Smallest change:** (1) One launch setting for sandboxed Codex jobs: the approval policy is never, as it was before. (2) Exactly this answer, with a real exit status, counts as gone. (3) The page recognizes the two standard directions of the server and shows the three existing answers with the same weight; beside Not yet stands after how many days the question returns. (4) A first answer of 429 together with a stored expiry in the past goes the way a 401 already goes, at most once per expiry.
3. **Left out:** (1) three other places that start Codex, among them the short judgement calls, which are to be measured with 0.180.0 before it is installed for daily use. (2) every time and every limit, and the rule that a question without an answer never counts as gone. (3) real recommendations, other questions, the stored cards, timers, permissions and what each answer does. The page repeats two sentences of the server; a test compares both with the server's source. (4) 401 and 403, a 429 with a login that is still valid or whose expiry is unknown, and the decision that a person must sign in again.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| The setting stands only in the branch for sandboxed background jobs | group-jobs-stay-inside-and-cards-do-not-push.md | upgrades/side-effects/jobs-stay-inside-and-cards-do-not-push.eli16.md |
| A question that gets no answer still counts as alive | group-jobs-stay-inside-and-cards-do-not-push.md | upgrades/side-effects/jobs-stay-inside-and-cards-do-not-push.eli16.md |
| A real recommendation still stands out | group-jobs-stay-inside-and-cards-do-not-push.md | upgrades/side-effects/jobs-stay-inside-and-cards-do-not-push.eli16.md |
| A login that is still valid is not touched | group-jobs-stay-inside-and-cards-do-not-push.md | upgrades/side-effects/jobs-stay-inside-and-cards-do-not-push.eli16.md |

The members share no file. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** each corrects one thing that was seen or measured, and they are independent. One test run serves them, and each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; no member reads what another one writes.
- **Which setting removes it?** None is needed; a revert does.

## Side-effects questions

1. **Over-block:** A background job on Codex that wants to write outside its work folder is refused, as before the Codex update. A renewal that fails for lack of network uses up the one attempt for that expiry; the reading then stays missing until something else renews the login, as today.
2. **Under-block:** The measurement was made once, on one Linux machine, with one model, outside Instar. An unknown new wording of tmux is again answered by the slower checks. If the server changes its two standard sentences, a new one is shown as a recommendation again until the page knows it; a test compares both. A 429 whose expiry is unknown is not renewed. Two machines may each try once.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** no member gains authority. See docs/signal-vs-authority.md.
5. **Interactions:** none between the members; they share no file. 
6. **External surfaces:** background jobs on Codex keep to their own work folder, also with Codex 0.180.0; the server is back sooner after it has ended; a project card on the dashboard shows three equal answers and when the question returns; the usage of an account comes back without a new sign-in; the list of accounts on the server carries one more field, the last expiry that was tried.
7. **Multi-machine posture:** machine-local by design, as in the members' records.
8. **Rollback cost:** revert the commit, or one member's files. No migration.

## Framework generality

The new launch setting applies to sandboxed background jobs of codex-cli only, because only that program changed its behaviour; claude-code and gemini-cli jobs start as before. The expired login concerns accounts of claude-code only; codex-cli and gemini-cli accounts are read in another way. The other members do not branch on the program.

## Self-action

unbounded-self-action: no timer or job is added; an expired login is renewed at most once per expiry on each machine, and the attempt is saved before it is made.

## Tests

- The Codex setting: without the repair 107 of 111 cases of the two test files pass and exactly the four planned fail; with it all 1142 cases of the 52 named files that run pass, 10 need a real agent program and are skipped. The tests check the launch line, not Codex itself.
- The last session: without the repair 10 of 12 cases of the test file pass and exactly the two planned fail; with it all 400 cases of the 34 named files pass, none skipped.
- The project card: without the repair 20 of 23 cases of the changed test file pass and exactly the three planned fail; with it all 605 cases of the 22 named files pass (589 unit, 5 integration, 11 end to end), none skipped.
- The expired login: without the repair 42 of 52 cases of its test file pass and exactly the ten planned fail; with it all 1971 cases of the 155 named files pass (1574 unit, 316 integration, 81 end to end), none skipped.

## 6b. Operator-surface quality

One new text on an existing button of the project card: Asks again in, with the number of days from the question. No new button; no answer is filled in advance.

## 6c. Delight the user

The owner sees three equal answers on a project card and is not pushed to one. An agent whose server ended is back in seconds. The pictures show a sample weekly report at 390 and at 1280 pixels.

Before: upgrades/side-effects/shots/neutral-project-answers/before-390.png
After: upgrades/side-effects/shots/neutral-project-answers/after-390.png
Before: upgrades/side-effects/shots/neutral-project-answers/before-1280.png
After: upgrades/side-effects/shots/neutral-project-answers/after-1280.png

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop or timer. One renewal of an expired login per expiry, recorded before the attempt, so it cannot repeat itself.

## Seen before

- **Searched:** see each member's section, by its author (2026-12-25).
- **Found:** see each member's section.
- **Differs:** each correction stands in the one place where the gap was.

## Constitution check

Checked once for each change on 25 December 2026, all four runs completed; every point is answered in the member's record: one for the Codex setting, one for the supervisor, one for the project card, the proof on the live page, which is looked at after the installation without sending an answer, one for the expired login.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

**Pictures reviewed (Ladder Operations, with the member):** before-390.png and before-1280.png show a filled Not yet under Recommended; after-390.png and after-1280.png show three equal answers, and Not yet names the 14 days. All use sample data.

## Member: A sandboxed Codex job stays in its sandbox

- **Harm:** with Codex 0.180.0 a background job started with the options Instar uses made a file outside its sandbox in 3 of 3 runs. With 0.177.3 it was 0 of 3, and with 0.180.0 and this change's setting 0 of 2. Version 0.180.0 is not installed yet; its installation waits for this change.
- **Smallest change:** one launch setting, `approval_policy="never"`, for sandboxed Codex jobs. The same line in each machine's own Codex settings would also work, but it would have to be kept on every machine and for every account.
- **Left out on purpose:** three other places that start Codex. The branch for an explicitly chosen sandbox passes a flag that `codex exec` refuses, but nothing sets that option. The Codex adapter's own background start has no caller that was found. The short judgement calls and the adapter self test use their own launch lines; the judgement calls are to be measured with 0.180.0 before it is installed for daily use.

### Summary of the change

Codex 0.180.0 approves requests to leave the sandbox by itself in background runs. Instar now starts its sandboxed Codex jobs with the approval policy set to never, as `codex exec` behaved before. Tier 1, one runtime file.

### Decision-point inventory

None in Instar. Codex is told not to decide about leaving the sandbox by itself.

### What happens in both cases

Before: Codex 0.180.0 approves a request to leave the sandbox by itself in background runs. After: Instar starts its sandboxed Codex jobs with the approval policy set to never, so such a request is refused, as it was with 0.177.3.

### 1. Over-block

A job that asks to leave its sandbox is refused. That was already so with 0.177.3, so no job that works today loses anything.

### 2. Under-block

The other places that start Codex, named above, are not covered.

### 3. Level-of-abstraction fit

The setting stands in the one function that writes the launch line of Codex jobs, next to the choice of the sandbox.

### 4. Signal and authority

No new authority. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is moved, and no model call is added.

### 5. Interactions

The setting comes after the sandbox and network settings and before the prompt. Reply workers have full access on purpose, because their tools need it, and do not get it. Interactive sessions are not touched.

### 6. External surfaces

The launch line of a Codex job has one more setting.

### 6b. Operator-surface quality

No operator surface.

### 6c. Delight the user

- Screenshots: no visible change — no screen changes; one more setting in the launch line of a background job

### 7. Multi-machine posture

The same on every machine: each machine starts its own jobs with this line.

### 8. Rollback cost

Revert the commit. No migration or state repair.

### Framework generality

The setting belongs to Codex alone, because the changed default is Codex's own. The launch lines of Claude, Gemini, Pi and Grok do not change; the test with the pinned launch lines of all five shows it.

### Constitution check

One run on these records, completed, one possible violation.

- **Judgment Within Floors, a fixed "never" blocks every request to leave the sandbox.** The sandbox is itself the floor for these jobs, because they read text from outside, and no person is there to answer a request. The setting adds no new refusal: with Codex 0.177.3 such requests were refused too, so no job that works today loses a write. The finding is right that a job with a good reason to write outside is refused as well; that was so before, and this change does not alter it. The three runs show that the new version really opens the sandbox; they are not the reason for having one.

### Conclusion

A sandboxed job stays sandboxed after the Codex update. The proof is to repeat the measurement after this change is installed.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. The change starts and repeats nothing new. No registered class names this fault.

### Evidence pointers

tests/unit/frameworkSessionLaunch.test.ts.

### Seen before

- **Searched:** the open pull requests, the history of the launch function and its tests.
- **Found:** the change that gave these jobs network access to their own server, in the same place.
- **Differs:** that one opened the network and kept the file sandbox. This one keeps the file sandbox closed after a change in Codex.

### Second-pass review

**Reviewer:** the non-author reviewer, who did not write the change

**Verdict:** PASS on the code, read whole together with the launch function. The tests had not run when it was read; they have since run green on the same code.

1. The setting stands only in the jobs branch, before the prompt. The reply branch and the branch for an explicitly chosen sandbox stay as they are.
2. `codex exec` gets it as a setting, not as a flag that it would refuse.
3. It restores what 0.177.3 did, so nothing that works today is taken away.

The reader asked for two more places under "left out", the short judgement calls and the adapter self test. The author has added them. The judgement calls are to be measured with 0.180.0 too; if they leave their sandbox, that is an own change.

Tier 1. One runtime file, src/core/frameworkSessionLaunch.ts. Test file: tests/unit/frameworkSessionLaunch.test.ts.

- **Harm removed.** With Codex 0.180.0 a background job started with the options Instar uses made a file outside its sandbox in 3 of 3 runs. With 0.177.3 it was 0 of 3, and with 0.180.0 and this change's setting 0 of 2. Version 0.180.0 is not installed yet; its installation waits for this change.
- **Smallest change.** One launch setting, `approval_policy="never"`, for sandboxed Codex jobs. The same line in each machine's own Codex settings would also work, but it would have to be kept on every machine and for every account.
- **Left out on purpose.** Three other places that start Codex. The branch for an explicitly chosen sandbox passes a flag that `codex exec` refuses, but nothing sets that option. The Codex adapter's own background start has no caller that was found. The short judgement calls and the adapter self test use their own launch lines; the judgement calls are to be measured with 0.180.0 before it is installed for daily use.
- **In both cases.** Before: Codex 0.180.0 approves a request to leave the sandbox by itself in background runs. After: Instar starts its sandboxed Codex jobs with the approval policy set to never, so such a request is refused, as it was with 0.177.3.
- **Over-block.** A job that asks to leave its sandbox is refused. That was already so with 0.177.3, so no job that works today loses anything.
- **Under-block.** The other places that start Codex, named above, are not covered.
- **Layer and authority.** The setting stands in the one function that writes the launch line of Codex jobs, next to the choice of the sandbox. It gets no new power. See docs/signal-vs-authority.md.
- **Interactions.** The setting comes after the sandbox and network settings and before the prompt. Reply workers have full access on purpose, because their tools need it, and do not get it. Interactive sessions are not touched.
- **Multi-machine posture.** The same on every machine: each machine starts its own jobs with this line.
- **External surfaces.** The launch line of a Codex job has one more setting.
- **Rollback.** Revert the commit. No migration or state repair.

### Constitution check

One run on these records, completed, one possible violation.

- **Judgment Within Floors, a fixed "never" blocks every request to leave the sandbox.** The sandbox is itself the floor for these jobs, because they read text from outside, and no person is there to answer a request. The setting adds no new refusal: with Codex 0.177.3 such requests were refused too, so no job that works today loses a write. The finding is right that a job with a good reason to write outside is refused as well; that was so before, and this change does not alter it. The three runs show that the new version really opens the sandbox; they are not the reason for having one.

### Seen before

- **Searched:** the open pull requests, the history of the launch function and its tests.
- **Found:** the change that gave these jobs network access to their own server, in the same place.
- **Differs:** that one opened the network and kept the file sandbox. This one keeps the file sandbox closed after a change in Codex.

## Member: A server that ended comes back in seconds, also as the last session

- **Harm:** when the server had ended and no other session was open, the watcher took it for alive. Instead of at the next look it was started again only after 67 to 373 seconds. In that time nobody could reach the agent.
- **Smallest change:** the watcher now knows one more answer that means that the session is gone.
- **Left out on purpose:** all times and limits, and every unclear answer: if tmux does not answer or is busy, the watcher still does not conclude that the server is dead.

### Summary of the change

tmuxReportedSessionMissing also accepts a numeric exit status with trimmed stderr exactly "no current target", which tmux prints with exit-empty off and no session left. Tier 1, one statement.

### Decision-point inventory

None added.

### 1. Over-block

None. Nothing is blocked.

### 2. Under-block

Other words for the same thing stay unclear.

### 3. Level-of-abstraction fit

Simplest sound route: one function decides what an answer of tmux means, and the new answer belongs there.

### Framework generality

No difference between claude-code, codex-cli and gemini-cli.

### 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

No other open change touches this function.

### 6. External surfaces

Nothing new is shown.

### 7. Multi-machine posture

Each machine watches its own server.

### 8. Rollback cost

Revert the commit. No migration or state repair.

### Conclusion

A dead server is seen as dead. Two reports in three days: gaps of 67 to 72 seconds and of 369 to 373 seconds. About 12 seconds are normal.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. It adds no loop; the restarts keep their limits.

### Evidence pointers

tests/unit/supervisor-tmux-probe-unknown.test.ts. Two reports in three days: gaps of 67 to 72 seconds and of 369 to 373 seconds. About 12 seconds are normal.

### Seen before

- **Searched:** every place in the watcher that asks tmux, the earlier repair for unclear answers, and open changes in the same file.
- **Found:** one function decides whether an answer means gone. It knew three answers.
- **Differs:** a fourth answer is added to it, no second way.

### Constitution check

One completed run, 112 standards, one possible point. It is answered here; the code stays.

- **Is the repair proven?** The reviewer of the code ran no tests; the tests run separately, and both results stand in this record before the change is sealed. The exact answer of tmux was reproduced by the agent that sent the report, in a tmux of its own without any session. Here a small stand-in gives the same answer: without the change the watcher takes the server for alive, with it the restart begins. The time saved on a real machine has not been measured by us.

### Second-pass review

**Reviewer:** Increasing Throughput, a separate session that did not write the code. The builder found the place and proposed the solution.

**Verdict:** PASS on the code, on 25 December 2026, by reading. It ran no tests.

1. The new answer counts only after the check that tmux really ended with a number, so a timeout or a call that never started stays unclear.
2. The text must fit exactly. The old search inside longer texts is not widened.
3. The watcher asks for one named session. Without any session that one cannot exist either, so a living server cannot be taken for dead by this.
4. The two callers, the regular look and the planned restart, already act on "gone" at once. No time had to be changed.

Tier 1. Runtime file: src/lifeline/ServerSupervisor.ts. Test file: tests/unit/supervisor-tmux-probe-unknown.test.ts.

- **Harm removed.** When the server had ended and no other session was open, the watcher took it for alive. Instead of at the next look it was started again only after 67 to 373 seconds. In that time nobody could reach the agent.
- **Smallest change.** The watcher now knows one more answer that means that the session is gone.
- **Left out on purpose.** All times and limits, and every unclear answer: if tmux does not answer or is busy, the watcher still does not conclude that the server is dead.
- **Over-block and under-block.** None known.
- **Failure.** If a later version of tmux uses other words, it is as before: the slower check notices it.
- **Does the server wait?** No.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each machine watches its own server.
- **External surfaces.** Nothing new is shown.
- **Rollback.** Revert the commit. No migration or state repair.

### Seen before

- **Searched:** every place in the watcher that asks tmux, the earlier repair for unclear answers, and open changes in the same file.
- **Found:** one function decides whether an answer means gone. It knew three answers.
- **Differs:** a fourth answer is added to it, no second way.

### Constitution check

One completed run, 112 standards, one possible point. It is answered here; the code stays.

- **Is the repair proven?** The reviewer of the code ran no tests; the tests run separately, and both results stand in this record before the change is sealed. The exact answer of tmux was reproduced by the agent that sent the report, in a tmux of its own without any session. Here a small stand-in gives the same answer: without the change the watcher takes the server for alive, with it the restart begins. The time saved on a real machine has not been measured by us.

### Framework generality

No difference between claude-code, codex-cli and gemini-cli.

## Member: A project card gives each answer the same weight

- Harm and count: on 25 December 2026 all five live project confirmations marked directions as advice. Only the button that postpones the question was filled.
- Smallest change: recognize the standard project confirmation, show the three existing answers with the same weight and show the return time beside the postponement.
- Left out: actual recommendations, other questions, server records, timers, permissions and what each answer does. The dashboard copies two sentences from ChiefOfStaffWaitCards.ts to avoid adding a new field. A test checks both against the server source and exercises both versions on the page.

### Decision points

The card must be a server-owned project confirmation waiting on a person, with only “Not yet” as its question option. Done and Not important are separate card actions. An empty recommendation or either exact set of directions written by the Chief of Staff is neutral. Any other recommendation keeps its usual treatment. The time comes from the question itself. An unfamiliar time format adds no promise.

### Self-action

unbounded-self-action: none. Opening the card submits nothing.

### Signal vs authority

No authority added (docs/signal-vs-authority.md). Only a person can choose an answer. The tap still submits the exact original answer after confirmation.

### Interactions

The tile opens all three choices instead of singling out one. The confirmation shows the same directions under How to reply. The previous question wording and the new wording in #5184 both end with the return interval. If the server changes its standard directions, a new text will receive normal recommendation treatment until reviewed.

### External surfaces

Only the dashboard changes. Mobile apps and daily notes read the same records as before.

### 6b. Operator-surface quality (Operator-Surface Quality standard)

1. **Leads with the primary action?** Yes. Open card shows all choices without choosing one.
2. **Zero raw internals as primary content?** Yes.
3. **Destructive actions de-emphasized?** Put on hold and Remove for good stay separate from the answers.
4. **Plain language and phone width?** At 390 pixels each answer measures 356 by 44 pixels. The return time fits beside Not yet.

### 6c. Delight the user (Delight the User standard)

The pictures use a sample weekly report in Chromium. A separate read-only preview of the five actual cards checked the button sizes and confirmation wording at 390 pixels without sending an answer.

before-390.png and before-1280.png show the advice heading and a single filled answer. after-390.png and after-1280.png show equally sized answers and the date interval.

Before: upgrades/side-effects/shots/neutral-project-answers/before-390.png
After: upgrades/side-effects/shots/neutral-project-answers/after-390.png
Before: upgrades/side-effects/shots/neutral-project-answers/before-1280.png
After: upgrades/side-effects/shots/neutral-project-answers/after-1280.png

### Simplest robust route

simplestRobustRoute: this is it. The browser already receives the project kind, the exact instructions and the question. It can keep real advice intact without a new stored field or rewriting cards.

### Team posture

The same people can read and answer each card. The wording depends on the card and never on a guessed identity.

### Multi-machine posture

The change reads existing data. An older dashboard keeps the earlier styling until updated.

### Rollback cost

Revert the change and reload. No answer needs to be undone.

### Seen before

- **Searched:** card history, current main, the two open pull requests and the waiting changes checked by Turns.
- **Found:** #5114 added the postponement and #5184 changed how the question is worded.
- **Differs:** neither changed the visual suggestion. No waiting change touches these four files.

### Constitution check

One run on 25 December 2026 checked 112 standards. Rule 62 raised live proof. The preview used the actual five cards with local dashboard files. After installation the live dashboard still needs a check at phone and desktop widths, including opening the confirmation and cancelling. The owner chooses the answer. No answer was submitted for the owner.

### Second-pass review

**Reviewer:** Ladder Operations (non-author) approved the product code on 25 December 2026 and requested a test for both server messages. That test is included.

**Pictures reviewed by Ladder Operations:** before-390.png and before-1280.png showed a filled Not yet under Recommended. In after-390.png and after-1280.png all three choices have equal outlines and Not yet includes the 14-day reminder.

## Member: An expired login is renewed after too many requests

- **Harm:** the server reads for each account how much of its allowance is used. For an expired login the provider can answer with code 429, "too many requests", instead of 401, "not signed in". The server renewed a login only after 401. So one account had no reading for more than a day, and every read was refused.
- **Smallest change:** a first answer of 429 together with a stored expiry in the past goes the way a 401 already goes, at most once per expiry.
- **Left out on purpose:** 401 and 403, a 429 with a login that is still valid or whose expiry is unknown, the check whether another program has renewed the login, and the decision that a person must sign in again.

### Summary of the change

The token resolver passes expiresAt from its one credential read to the poller. A first 429 with a finite past expiry claims that expiry in SubscriptionPool (last429RefreshExpiry, saved before the exchange) and joins the 401/403 renewal path. A second 429 stays http-error. Tier 1.

### Decision-point inventory

The condition decides only whether the existing renewal is tried. It refuses nothing that worked before.

### 1. Over-block

A renewal that fails for lack of network or because it is slowed down uses up the one attempt for that expiry; giving it back would mean a new try at every reading. The same holds for a restart between saving the attempt and the renewal, and for a login that is busy at that moment. The reading then stays missing until something else renews the login, as today.

### 2. Under-block

A 429 whose expiry is unknown is not renewed. Two machines may each try once.

### 3. Level-of-abstraction fit

Simplest sound route: the one place that reads the allowance and already renews after 401.

### Framework generality

Only accounts of claude-code have this reading. codex-cli and gemini-cli are read in another way and are not touched.

### 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

No other open change touches these two files.

### 6. External surfaces

Nothing new is shown. The list of accounts on the server carries one more field with the time of the last expiry that was tried.

### 7. Multi-machine posture

Each machine renews its own stored login and remembers its own attempt. There is no lock between machines, as with 401 today.

### 8. Rollback cost

Revert the commit. No migration or state repair.

### Conclusion

An expired login no longer hides behind the answer 429. On the machine concerned it was read, before any renewal, that the stored expiry was in the past; a healthy account beside it gave the opposite answer. One ordinary call then renewed the login, and five minutes later the usage reading was back by itself. So an expired login was the cause, and one renewal cures it.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. At most one renewal per expiry on each machine; the mark is saved before the attempt and never goes back to an older expiry.

### Evidence pointers

tests/unit/quota-poller.test.ts. On the machine concerned it was read, before any renewal, that the stored expiry was in the past; a healthy account beside it gave the opposite answer. One ordinary call then renewed the login, and five minutes later the usage reading was back by itself. So an expired login was the cause, and one renewal cures it.

### Seen before

- **Searched:** the reading of the allowance, the renewal, the saving of accounts, and open changes at the same places.
- **Found:** the renewal exists, and the expiry stands in the same stored login that is read anyway. Only the 429 did not lead there.
- **Differs:** no second way to renew and no second reading of the login.

### Constitution check

One completed run, 112 standards, one possible point. It is answered here; the code stays.

- **Why only one renewal per expiry?** The answer 429 can also be true: too many requests. Then every further attempt would make it worse, and a renewal uses up the stored key for the next one. The limit was decided by the coordinating session for exactly this reason. It takes nothing away: before this change there was no renewal at all after a 429. The price is named in the record: if the login is busy at the moment of the one attempt, the reading stays missing as today, until the login is renewed in another way and gets a new expiry.

### Second-pass review

**Reviewer:** Increasing Throughput, a separate session that did not write the code. It set the scope and the limits beforehand, so the independent reading is the one of Ladder Operations.

**Verdict:** PASS on the code, on 25 December 2026, by reading. It ran no tests. It wrote point 5 of the code itself.

1. The expiry comes from the one reading of the stored login that already happens. No key is read twice, printed or logged.
2. The attempt is saved before the renewal. The pool works on a copy and takes it over only after saving, so a failed save leaves no mark and starts no renewal.
3. The mark is checked on the current list of accounts, not on the copy of the caller. Two readings at the same time therefore renew once, and a late answer for an older login cannot move the mark back.
4. After the renewal there is one more reading, as with 401. A second 429 ends there.
5. After the 429 only a real refusal (400, 401, or no stored key for renewing) leads to a new sign-in. A renewal that is itself slowed down or finds no network leaves the account in use. The second reader, Ladder Operations, found that the first version did not make this difference.
6. Price: such a failed renewal, a restart between saving and renewing, or a login that is busy just then uses up the one attempt, and the reading stays missing as today.

Tier 1. Runtime file: src/core/QuotaPoller.ts, src/core/SubscriptionPool.ts. Test file: tests/unit/quota-poller.test.ts.

- **Harm removed.** The server reads for each account how much of its allowance is used. For an expired login the provider can answer with code 429, "too many requests", instead of 401, "not signed in". The server renewed a login only after 401. So one account had no reading for more than a day, and every read was refused.
- **Smallest change.** A first answer of 429 together with a stored expiry in the past goes the way a 401 already goes, at most once per expiry.
- **Left out on purpose.** 401 and 403, a 429 with a login that is still valid or whose expiry is unknown, the check whether another program has renewed the login, and the decision that a person must sign in again.
- **Over-block and under-block.** None known.
- **Failure.** If the renewal is really refused, a person is asked to sign in again, as today. If the renewal itself is slowed down or there is no network, the account stays in use and only the reading is missing, as today. The same holds if the attempt cannot be saved.
- **Does the server wait?** No.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each machine renews its own stored login and remembers its own attempt. There is no lock between machines, as with 401 today.
- **External surfaces.** Nothing new is shown. The list of accounts on the server carries one more field with the time of the last expiry that was tried.
- **Rollback.** Revert the commit. No migration or state repair.

### Seen before

- **Searched:** the reading of the allowance, the renewal, the saving of accounts, and open changes at the same places.
- **Found:** the renewal exists, and the expiry stands in the same stored login that is read anyway. Only the 429 did not lead there.
- **Differs:** no second way to renew and no second reading of the login.

### Constitution check

One completed run, 112 standards, one possible point. It is answered here; the code stays.

- **Why only one renewal per expiry?** The answer 429 can also be true: too many requests. Then every further attempt would make it worse, and a renewal uses up the stored key for the next one. The limit was decided by the coordinating session for exactly this reason. It takes nothing away: before this change there was no renewal at all after a 429. The price is named in the record: if the login is busy at the moment of the one attempt, the reading stays missing as today, until the login is renewed in another way and gets a new expiry.

### Framework generality

Only accounts of claude-code have this reading. codex-cli and gemini-cli are read in another way and are not touched.
