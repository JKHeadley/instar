# Side-Effects Review — Group: lists wait less, agents keep their notes, and checked requests close the same night

**Version / slug:** `group-shorter-waits-small-looks-checked-first`

**Change class:** correction — corrects: observed: One quick reply from an unreliable computer could make the next list wait the full five seconds again.; On 31 December 2026 one look for a new version fetched 1.4 MB from the registry to read a single number.; On 31 December 2026 finished requests with a checked proof still stood open, because the nightly look had stopped at its daily share for old requests before it came to them.; On 31 December 2026 a full test run was red although every case in it had passed.; In the night of 30 December 2026 no conversation on a computer got a note of its recent work for about ten hours, because the notes counted against the shared daily cents of the model queue. — surface: Lists assembled from several computers, including Needs You, Accounts, sessions and chat search. and your computers fetch far less data when they look for a new version and the list of what a person has asked for and the tests of the dashboard and the short notes an agent reads when it takes up its work again

1. **Harm, one per member:** (1) When one of several computers kept dropping out, a single quick reply from it was enough to make the next list wait the full five seconds again. (2) To learn the number of the newest version, a computer fetched the whole record of all versions, about 1.4 MB, at every look that found the record changed. That also happened over the data connection of a phone. (3) Every night the agent closes the requests that are finished. When the share for old requests was used up, the look stopped at once, and finished requests that somebody had already checked stayed open. The look reported success without saying what it had not reached. (4) One test had shut down its own servers, and a connection it had started tried to reach them once more. Nothing in the test listened for the refusal, so it counted as an error outside every case, and the whole run had to be repeated. (5) A small model writes short notes of what an agent is doing, so that the agent finds its place again. They were charged at an assumed price to a daily sum that other background work shares. When the sum was reached, every note stopped until the next day or a restart, and agents went on with old notes.
2. **Smallest change:** (1) The last silence is remembered separately for each computer, for ten minutes, also after a quick reply. With no saved page a list then waits 0.4 seconds for a computer that is still silent and two seconds for one that has answered again. LIVE: to be looked at after the installation, the time a list needs after one silence and after a reply, and the name of the missing computer. (2) The same registry has a short address that names the newest version in 119 bytes. The look asks there first; anything but a plain answer leads to the old way. LIVE: as soon as a computer runs this version. (3) Requests with a valid checked proof come first and do not wait for the share, and the look counts what it did not reach. LIVE: with the installation, where the nightly look is switched on; the checked proofs are compared with the list on the next morning. (4) Each of the two test clients in one test file now listens for connection errors, as the real ones do. LIVE: with the landing; tests only. (5) A caller that has a daily token limit of its own can say so; its calls then neither count against the shared sum nor stop at it. The notes say so. LIVE: to be looked at after the installation, that notes are still written after more than 300 since the start of the server.
3. **Left out:** (1) The limits for saved pages, the retry delays and the ten seconds of the request in the background stay. Sending input, closing a session and restarting it do not use the shorter wait. (2) No new schedule, and no change to downloading, checking or installing a version. (3) The share for old requests, the conditions for a proof and the order of the other requests stay. (4) A general rule that ignores errors outside the cases. Such an error can be a real fault, and it still turns a run red. (5) The shared sum, the part of it kept for requests of a person, the number of calls at the same time, and the own token limit of the notes stay.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| Remember a recent silence after a computer replies | group-shorter-waits-small-looks-checked-first.md | upgrades/side-effects/shorter-waits-small-looks-checked-first.eli16.md |
| The look for a new version reads one number, not the whole list | group-shorter-waits-small-looks-checked-first.md | upgrades/side-effects/shorter-waits-small-looks-checked-first.eli16.md |
| A request with a checked proof closes the same night | group-shorter-waits-small-looks-checked-first.md | upgrades/side-effects/shorter-waits-small-looks-checked-first.eli16.md |
| One dashboard test no longer turns a whole test run red after its cases have passed | group-shorter-waits-small-looks-checked-first.md | upgrades/side-effects/shorter-waits-small-looks-checked-first.eli16.md |
| Agents keep getting notes of their recent work when a shared daily limit is reached | group-shorter-waits-small-looks-checked-first.md | upgrades/side-effects/shorter-waits-small-looks-checked-first.eli16.md |

The members share no file. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** each corrects one small daily loss of time or data, and they share no file, and they are independent. One test run serves them, and each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; no member reads what another one writes.
- **Which setting removes it?** For the list wait no setting is added. For the version look no setting is added. For the nightly look no setting is added. For the test clients no setting is added. For the notes no setting is added.

## Side-effects questions

1. **Over-block:** A computer that needs more than two seconds after it has come back can be missing from more lists during those ten minutes. The answer names it. A newest version with an unusual number, such as a trial version, is not taken from the short answer; the old way is asked, as before. None; nothing is refused that was allowed before. None. More notes can be written on a busy day, on the subscriptions that are used already.
2. **Under-block:** A computer that has not been silent before can still hold a list for almost five seconds, once. A setting that follows another mark than the newest edition is not seen by the short address. A computer that reaches the registry only through a proxy from the settings of npm loses up to five seconds and then takes the old way. The number of requests that were not reached also counts closed ones that are only looked at again. A connection that fails for a moment during a case and then comes back is no longer reported; a browser is just as quiet there. A note that reaches its own token limit stops as before and is written later. That a caller really has a limit of its own is a promise of the caller; three places in one file make it.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** The shorter list wait reads no more than before. Sending input, closing and restarting ask the target directly with their own limits. The number is only a hint that a newer version exists. What may be installed is decided by package, source and signer as before. A request closes only on what would have closed it before, on an earlier night. The test clients touch no permission. The notes decide nothing and give no authority. See docs/signal-vs-authority.md.
5. **Interactions:** none between the members; they share no file. The request to the slow computer goes on in the background, and a later list can hold its rows. The whole look keeps its limit of fifteen seconds. The list of changes and the rule against older versions stay as they are. A later word of the person opens a request again, as before. None; every case still waits for the answer it checks. The notes still wait for a free place in the queue and let requests of a person go first.
6. **External surfaces:** None beyond the lists themselves; no other request is sent; The same registry is asked, for less; the request names neither the computer nor its owner; The result of the nightly look has one new number; None; None.
7. **Multi-machine posture:** Each computer remembers the silence of the others for itself. Taking a computer out of the pool clears its memory. Each computer looks for a new version itself, with its own npm settings. The old and the new way name the same number for the usual settings. Only the computer that holds the request record makes the nightly look, as before. The test clients run only on the computer that tests. Each computer has its own queue and its own limits, as before.
8. **Rollback cost:** revert the commit, or one member's files. After a revert lists wait as before. The kept time lies only in memory. After a revert the version look fetches the whole record again. Nothing is stored. After a revert the look stops at the share again. What was closed by a checked proof stays closed until a later word opens it. After a revert the test can turn a run red again after its cases have passed. After a revert the notes count against the shared sum again. Nothing is stored.

## Framework generality

The list wait belongs to the server and is the same for every agent program. The version look runs in the server and is the same for every agent program. The nightly look runs in the server and is the same for every agent program. The test clients concern no agent program. The notes are written for conversations of Claude Code and Codex through the same queue.

## Self-action

unbounded-self-action: no timer or job is added.

## Tests

- Without the change exactly the five planned cases of the 47 in the three test files fail. With it all 18889 cases of the 119 named files pass, none skipped.
- Without the change exactly the eleven new or changed cases fail. With it 20178 cases in 152 files pass on Linux and 55 cases on a Mac. No case asks the real registry. Run once by hand against the real registry, the function used 126 bytes and named the same version as the old way.
- Without the change exactly the two planned cases fail. With it all 19031 cases of the 123 named files pass, none skipped.
- Tests only. Kept open for four seconds after it has closed its servers, the old file ends red with all four cases green, and the repaired one ends green.
- Without the change exactly the three planned cases fail. With it all 2013 cases of the 109 named files pass, none skipped.

## 6b. Operator-surface quality

No page for the lists changes; they use the states for waiting and incomplete that they have. No page for the version look changes. No page for the nightly look changes. No page for the test clients changes. No page for the notes changes.

## 6c. Delight the user

What was wrong or incomplete is right.

No visible change: no rendered screen differs.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No timer or job is added. No timer and no new request for the lists; one time is kept in memory for each computer. The version look keeps its schedule and asks at most twice, the second time only when the first gave no number. The nightly look goes through at most the checked requests in addition and asks a model no more often. The test clients repeat nothing that they did not repeat before. A note that the server starts by itself asks its own token limit first; a note about a message of a person needs that message.

## Seen before

- **Searched:** see each member's section, by its author.
- **Found:** see each member's section, and what a comparison with every landed paper gives:
  - Remember a recent silence after a computer replies: Earlier landed changes: none near. Words searched: remember, recovering, silence, assembled, computer, replies, shorter, recent.
  - The look for a new version reads one number, not the whole list: Earlier landed changes: none near. Words searched: npm, look, proxy, newest, short, versions, followed, view.
  - A request with a checked proof closes the same night: 2026-12-28 #5539 "A request closes by an opened proof"; 2026-12-29 #5636 "A request can also end as replaced, or because its moment has passed"; 2026-12-28 #5611 "A landed change to a screen counts as done only after somebody has used it".
  - One dashboard test no longer turns a whole test run red after its cases have passed: 2026-12-28 #5598 "A short stall no longer turns a test red"; 2026-12-30 #5727 "The clock of a health test starts at a whole number"; 2026-12-26 #5394 "A late answer is not written after the check has ended".
  - Agents keep getting notes of their recent work when a shared daily limit is reached: 2026-12-30 #5714 "Group: agents keep getting notes of their recent work all day"; 2026-12-30 #5714 "Agents keep getting notes of their recent work all day".
- **Differs:** The retry delay forgot a silence at the first quick reply; now the silence is kept beside it. The look read one number out of the whole record; now it asks for the number. The look took all requests in one line; now the checked ones come first. The real connections listened already; the two stand-ins in the test did not. An earlier change raised the own limit of the notes; this one takes them out of the shared sum.

## Constitution check

Checked for each change by 31 December 2026 (one check for the list wait; one check for the version look; one check for the nightly look; one check for the test clients; one check for the notes), every run completed; every point is answered in the member's record: One completed check for the shorter list wait with three questions, all answered in the record, One completed check for the version look with six findings, each answered; none changed the code, One completed check for the nightly look with five points; one changed the text, four were answered, One completed check for the test clients with two remarks on one point, answered in the record, One completed check for the notes with four points, all answered; two sentences of the record were corrected.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

## Member: Remember a recent silence after a computer replies

- **Harm:** One quick reply from an unreliable computer could make the next list wait the full five seconds again.
- **Smallest change:** Remember the last silence separately for each computer, even after a quick reply clears the retry delay.
- **Left out on purpose:** Existing saved page limits, retry delays and the ten second background request limit stay in place. People and sign-in repair lists still keep no old rows. Every list assembled through the shared reader uses this shorter wait, and so does chat search. Sending input, closing a session and restarting it do not use it. They still check the target directly with their original deadlines.

### Summary of the change

Lists such as Needs You and Accounts can open sooner when one computer keeps dropping out. You do not need to change any settings.

### Decision-point inventory

- With no saved page, allow up to 400 milliseconds after one silence. Once the computer answers again, allow up to two seconds until ten minutes after the last silence. Keep any shorter deadline already in effect.
- A computer that needs more than two seconds after recovering may be missing from more lists during those ten minutes. The response names the computer. Its request can finish in the background, and a later read can include its rows.
- Every list assembled through the shared reader uses this shorter wait, and so does chat search. Sending input, closing a session and restarting it do not use it. They still check the target directly with their original deadlines.

### 1. Over-block

A computer that needs more than two seconds after recovering may be missing from more lists during those ten minutes. The response names the computer. Its request can finish in the background, and a later read can include its rows.

### 2. Under-block

A healthy computer that has never been silent can still take its normal time to reply.

### 3. Level-of-abstraction fit

Simplest sound route: A reply clears the existing retry delay so new requests can begin. It also used to erase the reason for a shorter wait. Keeping one time per computer lets requests resume immediately while still allowing a recovering computer more time than a silent one. It adds no polling or latency tracker.

### Framework generality

A missing response leaves the list incomplete. The server keeps the identity of the missing computer in the response.

### 4. Signal and authority

Every list assembled through the shared reader uses this shorter wait, and so does chat search. Sending input, closing a session and restarting it do not use it. They still check the target directly with their original deadlines. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

The existing response state and elapsed time determine the wait. A late reply says nothing about the status of the work.

### 5. Interactions

Existing saved page limits, retry delays and the ten second background request limit stay in place. People and sign-in repair lists still keep no old rows.

### 6. External surfaces

Lists assembled from several computers, including Needs You, Accounts, sessions and chat search.

### 7. Multi-machine posture

A silent failure or a request that takes the full normal wait records a silence. An early list response alone does not. A computer that still has not answered keeps the short wait even after ten minutes. Removing it from the pool clears its history.

### 8. Rollback cost

Reverting restores the previous wait after a quick reply. The extra time is kept only in memory and needs no data conversion.

### Conclusion

If a computer is still answering, some of its items may be missing. The request continues in the background, and a later update can show those items. In the timed test a recovering computer answers in 1.5 seconds and its rows appear. A different computer with no silence history can still take 4.5 seconds. At exactly ten minutes the normal wait applies again if the computer has replied.

### Class-Closure Declaration

`unbounded-self-action`: The list still identifies incomplete coverage. A later successful response can supply the missing items. The existing retry schedule and background request deadline bound the work.

### Evidence pointers

tests/unit/conversation-peer-pages.test.ts, tests/integration/telegram-reads-silent-machine.test.ts and tests/e2e/conversation-list-pins-alive.test.ts. In the timed test a recovering computer answers in 1.5 seconds and its rows appear. A different computer with no silence history can still take 4.5 seconds. At exactly ten minutes the normal wait applies again if the computer has replied.

### Seen before

In the timed test a recovering computer answers in 1.5 seconds and its rows appear. A different computer with no silence history can still take 4.5 seconds. At exactly ten minutes the normal wait applies again if the computer has replied.

### Constitution check

The December 30 review at 23:52 Pacific checked 113 standards and raised three questions.

1. A single quick reply used to bring back the full five second wait on the next slow read. The existing 400 millisecond limit now applies after one silence. Applying it after recovery also left out a tested reply that took 1.5 seconds. The two second allowance includes that reply. A 2.5 second reply can still miss the list until the ten minute window expires. Tests cover both sides of that boundary. These are timing choices, with no claim that they are optimal. The background request keeps its normal deadline.
2. A list returning early leaves the request running. A later read can include the result where the reader retains pages. Readers that refresh automatically keep doing so. No new refresh mechanism was added. The wording no longer asks anyone to check again.
3. The retry delay answers when the next request can begin. A successful reply clears it. Reusing it to remember a silence would delay new requests or lose the silence on recovery. One time on the existing record separates those decisions without a new timer or another request.

### Second-pass review

**Reviewer:** App Performance

**Verdict:** PASS by source review on 2250e70d against c3854276. The reviewer compared the landed changes with the recovered draft. All additions and removals matched. The builder supplied the program and tests separately.

The verified receipts cover the three changed test files and the separate checks for session input, close and restart. App Performance compared 060c6e8f with the tested version and confirmed that the reader, three changed tests and three session action tests are identical. The six callers still use the same waits. The package review is separate. A computer taking more than two seconds after recovery can be missing more often during the ten minute window.

The release base is 1.3.3084. The builder compared the complete change on 060c6e8f with the tested change on 2250e70d. Both differences match byte for byte. The four files also match in full. The baseline tests on 675a0794 match those on 63b2ddfd. The receipts come from the tested pair.

Tier 1. Runtime file: src/server/conversationPeerPages.ts. Test file: tests/unit/conversation-peer-pages.test.ts, tests/integration/telegram-reads-silent-machine.test.ts and tests/e2e/conversation-list-pins-alive.test.ts.

- **Harm removed.** One quick reply from an unreliable computer could make the next list wait the full five seconds again.
- **Smallest change.** Remember the last silence separately for each computer, even after a quick reply clears the retry delay.
- **Left out on purpose.** Existing saved page limits, retry delays and the ten second background request limit stay in place. People and sign-in repair lists still keep no old rows. Every list assembled through the shared reader uses this shorter wait, and so does chat search. Sending input, closing a session and restarting it do not use it. They still check the target directly with their original deadlines.
- **Over-block and under-block.** A computer that needs more than two seconds after recovering may be missing from more lists during those ten minutes. The response names the computer. Its request can finish in the background, and a later read can include its rows.
- **Failure.** A computer that needs more than two seconds after recovering may be missing from more lists during those ten minutes. The response names the computer. Its request can finish in the background, and a later read can include its rows.
- **Does the server wait?** The list waits only up to the applicable deadline. The original request continues in the background. Other server work continues during the wait.
- **Layer and authority.** Every list assembled through the shared reader uses this shorter wait, and so does chat search. Sending input, closing a session and restarting it do not use it. They still check the target directly with their original deadlines. See docs/signal-vs-authority.md.
- **Multi-machine posture.** A silent failure or a request that takes the full normal wait records a silence. An early list response alone does not. A computer that still has not answered keeps the short wait even after ten minutes. Removing it from the pool clears its history.
- **External surfaces.** Lists assembled from several computers, including Needs You, Accounts, sessions and chat search.
- **Rollback.** Reverting restores the previous wait after a quick reply. The extra time is kept only in memory and needs no data conversion.
- LIVE: To be looked at after the installation: compare the time to open the list after one silence and after a reply. Check the missing computer label and the next complete read.

### Seen before

In the timed test a recovering computer answers in 1.5 seconds and its rows appear. A different computer with no silence history can still take 4.5 seconds. At exactly ten minutes the normal wait applies again if the computer has replied.

### Constitution check

The December 30 review at 23:52 Pacific checked 113 standards and raised three questions.

1. A single quick reply used to bring back the full five second wait on the next slow read. The existing 400 millisecond limit now applies after one silence. Applying it after recovery also left out a tested reply that took 1.5 seconds. The two second allowance includes that reply. A 2.5 second reply can still miss the list until the ten minute window expires. Tests cover both sides of that boundary. These are timing choices, with no claim that they are optimal. The background request keeps its normal deadline.
2. A list returning early leaves the request running. A later read can include the result where the reader retains pages. Readers that refresh automatically keep doing so. No new refresh mechanism was added. The wording no longer asks anyone to check again.
3. The retry delay answers when the next request can begin. A successful reply clears it. Reusing it to remember a silence would delay new requests or lose the silence on recovery. One time on the existing record separates those decisions without a new timer or another request.

### Framework generality

A missing response leaves the list incomplete. The server keeps the identity of the missing computer in the response.

## Member: The look for a new version reads one number, not the whole list

### What this change holds

Harm. To learn the number of the newest version, a computer fetches the registry's whole record of all versions, about 1.4 MB, at every look that finds the record changed. That also happens over a phone's data connection.
Smallest change. The same registry has a short address that names only the newest version, in 119 bytes. The look asks there first. Anything but a plain answer leads to the old way.
Left out. No new setting, no new schedule and no change to downloading, checking or installing a version.

### Decision points

None is added. Whether a version is newer, whether it is installed and when, is decided as before.

### Over-block and under-block

Over-block: a newest version with an unusual number, such as a trial version, is not taken from the short answer; npm is asked, as before. Under-block: an npm setting `tag` other than `latest` was followed by `npm view` and is not followed by the short address, so the number is the same as before for the usual npm settings.

### Failure modes

Another registry is set, or npm's setting cannot be read: the short address is not asked at all. The registry is away, slow, sends another status, a redirect, broken text or no usable number: `npm view` is asked. Both fail: the last known state is returned, as today. A computer that reaches the registry only through a proxy from npm's own settings: the short request does not use that proxy, loses up to five seconds, and then the old way is taken.

### Level of abstraction

The change sits in the one place that asks for the newest version. Its callers see the same answer.

### Interactions

The whole look keeps its limit of fifteen seconds: up to three for npm's setting, up to five for the short answer, the rest for `npm view`, which keeps at least about seven. The list of changes for a new version, the memory of the last look and the rule against older versions are unchanged. The short answer also names other marks; they are not read.

### External surfaces

The same registry is asked, for less. The request carries nothing about the computer or its owner.

### Signal vs authority

The number is a hint that a newer version exists, as before. What may be installed is decided by the package's version, source and signer.

### Self-action

`none added`: no new loop, timer or retry. One look asks at most twice, the second time only when the first gave no number.

### Class-Closure Declaration

`whole-list-for-one-number`: guard, one case holds that a good short answer is enough and that npm's whole record is not asked for (tests/unit/update-checker-apply.test.ts).

### Multi-machine posture

Machine-local by design: each computer looks for itself, with its own npm settings. Computers with the old and the new way get the same number.

### Team posture

No person, permission or conversation is involved.

### Cases that hold the limits

Nine ways the short answer can be missing or odd all lead to `npm view` within the old limit. A newest version older than the installed one is not offered. Another registry whose address only begins like the public one is not asked. All in tests/unit/update-checker-apply.test.ts.

### Rollback cost

Take the commit back. Nothing is stored.

### Simplest robust route

`simplestRobustRoute`: yes. Start: one number is wanted and the whole record is fetched. End state: the number is read where it stands alone, and the old way stays for every other case. Two simpler ways were looked at. Asking only the short address would leave computers with another registry without any answer. `npm view` with fewer fields fetches the same whole record. Limits: at most two requests per look, inside the time the look always had.

### Seen before

- **Searched:** the look for a new version and every other place in the program that asks the registry for it.
- **Found:** one place, used by the server and by the way back to an earlier version.
- **Differs:** nothing else in the program reads the registry's tags.

### Constitutional review

One run on 31 December 2026 over the record and the change: six findings, each answered in the side-effects record; none changed the code, two led to a proof on the real registry.
- **Verify the State, Not Its Symbol** (a computer may follow another tag): right, and the record says so: the number is the same for the usual npm settings. Reading npm's `tag` as well would add a second question to every look for a setting that nobody is known to use here.
- **Verify the State, Not Its Symbol** (the case for a slow answer does not measure fifteen seconds): right. The case holds that the old way still gets a positive time inside the old limit; the limits themselves are handed to the program call and to the request, which end by them.
- **Judgment Within Floors** (three and five seconds have no measurement behind them): npm's setting was read in about a tenth of a second and the short answer came in a quarter. When both use their whole time, npm keeps about seven seconds. If that is too little, the look returns the last known state, as it does today, and the next look asks again.
- **Bounded Blast Radius** (no limit on the size of the short answer): the address is the public registry's own, redirects are refused, and reading ends after five seconds. The way before it read 1.4 MB from the same registry without a limit.
- **Fixture Realness** and **Bug-Fix Evidence Bar** (only invented answers in the cases): the function of this commit was run once by hand against the real registry on 31 December 2026. It asked for npm's setting and the short address, received 126 bytes, did not call `npm view`, and named the version `npm view` names.

### Second-pass review

**Reviewer:** Machine Stewardship, who reported the harm and wrote no line of the change, read the code and the cases on 30 December 2026: CODE PASS on 1c728f6c. The code and the cases are the same in this commit; only these papers were added after that reading. Two points were known and accepted there: npm's proxy setting and an npm `tag` other than `latest` are not followed by the short request.

## Member: A request with a checked proof closes the same night

- **Harm:** Every night the agent looks at the requests a person has made and closes what is finished. Old requests may use only a part of the day's allowance for a model's judgment. When that part was used up, the look stopped at once. A request whose proof somebody had already opened and checked needs no such judgment, but it stood in the same line and was left behind too. The look then reported success without saying how many it had not reached.
- **Smallest change:** requests with a valid checked proof come first and do not wait for the share, and the look counts what it did not reach.
- **Left out on purpose:** The share for old requests is not raised. What counts as a proof, who may check it, and the rule that a later word of the person opens a request again are the same. A change to a screen that nobody has used yet still waits for a judgment. The order of all other requests stays.

### Summary of the change

IntentReview.ts sorts the checked requests first, lets them pass when the share is used up, stops before a judgment in that case, and counts what was not reached. The test file holds the two cases.

### Decision-point inventory

May this request be decided without a judgment? Only a valid checked proof says so, read by the same function as before. Everything that needs a judgment keeps the limit.

### 1. Over-block

None. Checked requests come first, and they get no judgment of their state outside the share.

### 2. Under-block

The number counts every request that the look goes through, so closed ones that are only looked at again are in it too. It is not a count of open work.

### 3. Level-of-abstraction fit

Simplest sound route: The stop was in the nightly look, and the change is in the same place. The daily share itself is counted elsewhere and is not touched.

### Framework generality

The look runs in the server and is the same for every program a session runs in.

### 4. Signal and authority

No new authority. A request closes only on what would have closed it before, on an earlier night. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No new model call. A request that needs a judgment of its state does not get one outside the share.

### 5. Interactions

Requests that ended as replaced, or because their moment had passed, are checked proofs as well and also come first. The question about screens is asked as before and costs a small part of the allowance.

### 6. External surfaces

The result of the nightly look has one new number, which the reading of the request record shows with the others. No page changes.

### 7. Multi-machine posture

The look runs on the machine that holds the request record, as before. The new number travels nowhere else.

### 8. Rollback cost

Revert the commit. The look stops at the share as before. Requests that were closed by a checked proof stay closed, and a later word opens them again.

### Conclusion

What is already proven no longer waits behind what still has to be judged, and a look that did not reach everything says so. The two listed cases show this before the merge. In addition, the session that ordered it compares the checked proofs with the request record on the morning after the installation: no checked request is left that the look did not reach.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. A checked request ends in the same night. The others are counted and come first by age on the next one.

### Evidence pointers

tests/unit/intent-alignment-review.test.ts. The two listed cases show this before the merge. In addition, the session that ordered it compares the checked proofs with the request record on the morning after the installation: no checked request is left that the look did not reach.

### Seen before

- **Searched:** the nightly look, its daily share for old requests, the reader of checked proofs, and the changes of the last days to the same file.
- **Found:** the look ended with a plain stop at the first old request after the share was used up. The reader of checked proofs already gives nothing for a proof that is missing, broken or older than the person's last word.
- **Used again:** that reader with all its conditions, once for the order and once more at the moment of the decision.

### Constitution check

One completed run on 31 December 2026 at 09:14 Pacific, 113 standards, 5 possible points. One changed the text, four are kept:

- **The new number (Verify the State, Not Its Symbol):** changed. The paper no longer calls it the number of waiting requests. It is the number the look did not reach, and closed requests that are only looked at again are in it.
- **The share for old requests (Judgment Within Floors):** kept, because it is not part of this change. The change takes the checked requests out of it, which leaves the share to those that need a judgment. New requests never wait for it.
- **The number stays on one machine (Always a Multi-Machine Entity):** kept. Only the machine that holds the request record makes the look, so there is one number and it stands with that record.
- **A look after the installation (No Manual Work):** kept. Both cases run before the merge and at every later one. The comparison on the morning after comes in addition, and the look now reports by itself what it did not reach.
- **The person's own list (Live-User-Channel Proof Before Done):** kept. No page and no text changes, and a request closes by the same step as before, only on an earlier night.

### Second-pass review

**Reviewer:** echo-jobs-projects-and-one-source-of-truth, a session that did not write the code, on 31 December 2026. It wrote the order for this change and these papers.

**Verdict:** PASS on the code and its meaning

1. The reviewer compared the built lines with the reviewed ones. They are the same, and the head for the red run holds the same test.
2. A proof is valid only by the function that was there before. It is asked once for the order and once more when the request is decided.
3. A request whose state needs a judgment gets none after the share is used up. It is left as it is and counted.
4. The person's own confirmation and a request they took back count as before.
5. The new number counts every request the look goes through. Closed ones that are only looked at again are in it too, and this paper says so.
6. The reviewer ran no tests. The test runs, the type check and the code rules are listed apart.

Tier 1. Runtime file: src/intentAlignment/IntentReview.ts. Test file: tests/unit/intent-alignment-review.test.ts.

- **Harm removed.** Every night the agent looks at the requests a person has made and closes what is finished. Old requests may use only a part of the day's allowance for a model's judgment. When that part was used up, the look stopped at once. A request whose proof somebody had already opened and checked needs no such judgment, but it stood in the same line and was left behind too. The look then reported success without saying how many it had not reached.
- **Smallest change.** Requests with a valid checked proof come first and do not wait for the share, and the look counts what it did not reach.
- **Left out on purpose.** The share for old requests is not raised. What counts as a proof, who may check it, and the rule that a later word of the person opens a request again are the same. A change to a screen that nobody has used yet still waits for a judgment. The order of all other requests stays.
- **Over-block and under-block.** Nothing is refused that was allowed before.
- **Failure.** If the file with the checked proofs is missing or broken, there is no valid proof, and the look runs as before. If a proof disappears between the order and the decision, and the share is used up, the request is left as it is and counted.
- **Does the server wait?** Nothing waits. The look goes through at most the checked requests in addition.
- **Layer and authority.** No new authority. A request closes only on what would have closed it before, on an earlier night. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The look runs on the machine that holds the request record, as before. The new number travels nowhere else.
- **External surfaces.** The result of the nightly look has one new number, which the reading of the request record shows with the others. No page changes.
- **Rollback.** Revert the commit. The look stops at the share as before. Requests that were closed by a checked proof stay closed, and a later word opens them again.
- LIVE: on with the installation, where the nightly look at requests is switched on

### Seen before

- **Searched:** the nightly look, its daily share for old requests, the reader of checked proofs, and the changes of the last days to the same file.
- **Found:** the look ended with a plain stop at the first old request after the share was used up. The reader of checked proofs already gives nothing for a proof that is missing, broken or older than the person's last word.
- **Used again:** that reader with all its conditions, once for the order and once more at the moment of the decision.

### Constitution check

One completed run on 31 December 2026 at 09:14 Pacific, 113 standards, 5 possible points. One changed the text, four are kept:

- **The new number (Verify the State, Not Its Symbol):** changed. The paper no longer calls it the number of waiting requests. It is the number the look did not reach, and closed requests that are only looked at again are in it.
- **The share for old requests (Judgment Within Floors):** kept, because it is not part of this change. The change takes the checked requests out of it, which leaves the share to those that need a judgment. New requests never wait for it.
- **The number stays on one machine (Always a Multi-Machine Entity):** kept. Only the machine that holds the request record makes the look, so there is one number and it stands with that record.
- **A look after the installation (No Manual Work):** kept. Both cases run before the merge and at every later one. The comparison on the morning after comes in addition, and the look now reports by itself what it did not reach.
- **The person's own list (Live-User-Channel Proof Before Done):** kept. No page and no text changes, and a request closes by the same step as before, only on an earlier night.

### Framework generality

The look runs in the server and is the same for every program a session runs in.

## Member: One dashboard test no longer turns a whole test run red after its cases have passed

### Three questions

1. **Harm removed, and how often:** on 31 December 2026 a full test run was red although every case in it had passed. One test had shut down its own servers, and a connection it had started tried to reach them once more. Nothing in the test listened for the refusal, so it counted as an error outside every case. The whole run had to be repeated. It is the first such stop in the record of the full runs.
2. **Smallest change:** two lines in one test file: each of the two test clients now listens for connection errors, as the real ones do.
3. **Left out on purpose:** a general rule that ignores errors outside the cases. Such an error can be a real fault, and it still turns a run red.

### What is known and what is inferred

- Which of the two clients tried again is possible to narrow down, but not proven. Both can, so both listen.
- A connection error during a case is no longer reported by itself, whatever its kind. If the connection does not come back, the case still fails, because it waits for an answer that never comes. If it comes back, the case can pass.

### What changes

- **The client that stands for the browser** listens for a refused connection and does nothing. A browser does not throw there either.
- **The client that stands for the connection between two machines** listens too. The real one already does.

### 1. Over-block

None.

### 2. Under-block

A little. If one of the two connections fails for a moment while a case is still running and then succeeds, the case can pass, and nobody is told. Before, that turned the run red. It is accepted because a browser and the real connection between two machines are just as quiet there: they try again, and what the case checks is that nothing typed is lost. No case is gone and no comparison is changed.

### 3. Level-of-abstraction fit

In the test file, at the two places where it opens a connection.

### 4. Signal vs authority compliance

No permission is touched.

### 4b. Judgment-point check

None.

### 5. Interactions

None.

### 6. External surfaces

None.

### 6b. Operator-surface quality

No operator surface: nothing the owner sees or taps changes.

### 6c. Delight the user

No visible change.

### Self-action
unbounded-self-action: none. No restart, repeat, notice or message is added to the product.

### Simplest robust route
simplestRobustRoute: The change rests on the standard Zero-Failure: a test that fails without a fault in the product is repaired, not only repeated. Required outcome: the file ends without an error once its cases have passed. Failure prevented: a full run that has to be repeated for nothing. Guard: the listener sits only on the two clients of this file; errors outside the cases still count everywhere.

### 7. Multi-machine posture
machine-local BY DESIGN: Nothing is stored or shared between machines. Reason: test code.

### Team posture
Who may see: unchanged. Who may act: unchanged.

### 8. Rollback cost
Revert the commit. Nothing is stored.

### Seen before

- **Searched:** earlier full runs that were red without a red case, and all test files that open such a connection
- **Nearest record:** the landed change of 30 December 2026 for a page that a test left open
- **Found:** that one ends answers on their way to a page; it does not reach a connection that the page opens anew
- **Differs:** the same family, another way in. No other test file has a client that connects again by itself without listening.

### Constitution check

One run on 31 December 2026, 11:31: 113 standards checked, two remarks, both on the same point: a listener that is always there also hides an error during a case. True, and now said plainly under what is no longer caught, with the reason why it is accepted. The code was not changed.

### Second-pass review

**Reviewer:** Grouping and Publishing (non-author, who found the fault) read the change and the cases of the file. CODE PASS (31 December 2026). The question put to the reader was whether a case needs the error that the listeners now keep quiet. None does: every case learns what it checks from an answer it waits for, so a connection that does not come back still turns it red.

## Member: Agents keep getting notes of their recent work when a shared daily limit is reached

- **Harm:** while an agent works, a small model writes a short note of its recent work, so that the agent finds its place again when its context is shortened. These notes go through a queue that other background work uses too. The queue counts an assumed price for each call and stops all background work at a daily sum. A few hundred notes reached it, and then every note stopped until the next day began or the server was restarted. Agents continued with old notes.
- **Smallest change:** a caller can say that it has its own daily token limit. Its calls then neither count against the shared sum nor stop at it. The notes say so, and only where they really have such a limit.
- **Left out on purpose:** the shared sum itself, the share of it kept for a person's requests, the number of calls at the same time, the notes' own token limit, how often a note is written and what it holds.

### Summary of the change

LlmQueue.enqueue takes an option ownBrake. A background call with it skips the two checks against maxDailyCents and adds nothing to the daily sum. Interactive calls are always counted, with or without it. server.ts sets it for the chunk builder and the long-term view, which exist only with the context layers, and for the note writer only while the layers are on, because only then it asks the token budget.

### Decision-point inventory

None is added. One existing stop no longer applies to callers that have their own.

### 1. Over-block

Less than before: notes were refused in ordinary use, and other background work was refused because the notes had used up the sum.

### 2. Under-block

Notes about the owner's own messages never asked the token limit; they are bounded at thirty a minute for each conversation. That was so before. The shared sum could still stop them, and now no limit by the day does. A caller that sets the option without having its own limit would run without a daily one; the comment at the option says what it promises.

### 3. Level-of-abstraction fit

Simplest sound route: the queue, because the wrong count was made there. Only the callers that have their own limit say so.

### Framework generality

The notes are written for claude-code and codex-cli conversations alike, through the same queue. Both keep getting them.

### 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The hold-back when an account is short works before and after, on its own. Calls that wait and calls that give way to a person's request work as before.

### 6. External surfaces

None.

### 7. Multi-machine posture

Each computer has its own queue and its own limits, as before.

### 8. Rollback cost

Revert the commit. Nothing is stored.

### Conclusion

Notes that are written by themselves have one daily limit instead of two, their own, over the last 24 hours and counted anew after a restart. Notes about messages a person types have none by the day. That they really go on through a night without a restart is looked at after the installation. On the computer where it was seen the last note was written shortly before 23:00 Pacific on 30 December 2026 and the next one after the restart at 09:15. Pieces of conversation that waited for their summary in between name the reason themselves: the background work would have cut into the share kept for a person. Other work with the same small model went on all night, so the model itself was available.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. Everything the server starts by itself, the note after a stretch of work, the summary of a stretch and the long-term view, asks the token limit over the last 24 hours before each call; that is the end of any loop, and it stays. Notes about the owner's own messages do not ask it. They cannot feed themselves: each needs a message that a person typed, and automated messages are left out before.

### Evidence pointers

tests/unit/LlmQueue.test.ts, tests/e2e/context-layer-chunks-alive.test.ts. On the computer where it was seen the last note was written shortly before 23:00 Pacific on 30 December 2026 and the next one after the restart at 09:15. Pieces of conversation that waited for their summary in between name the reason themselves: the background work would have cut into the share kept for a person. Other work with the same small model went on all night, so the model itself was available.

### Seen before

- **Searched:** every use of the shared queue, the limits on the way from a session to its note, and earlier changes to the note writer.
- **Found:** an earlier change raised the notes' own token limit, because it had silenced them once. It did not look at the second limit, in the queue.
- **Differs:** this change does not raise the second limit. It takes the notes out of it, since they have their own.

### Constitution check

One completed run, 113 standards, four possible points, answered here. The code stays; two texts of this record were corrected.

- **A caller only has to say that it has its own limit.** True for the option itself: it is a promise, and its comment says what it promises. Three callers use it, all in one file. Two exist only together with the token limit, and the third sets it only while that limit is there. A tested case shows that the summaries still stop at it. Wrapping the queue around every kind of limit would be more code than the change.
- **Thirty notes a minute for each conversation.** That ceiling is older and is not touched. It is not the subject here, and it did not cause the silence.
- **Does everything come to an end?** Everything the server starts by itself asks the token limit first. Notes about the owner's own messages do not, and did not before; each needs a message that a person typed, so they cannot feed themselves. The first text said "any loop" without this difference and is corrected.
- **The conclusion promised a daily limit for every note.** Right. It now names the notes that have none by the day, and that the count begins anew after a restart.

### Second-pass review

**Reviewer:** Token Pacing, another session than the builder. The change was built by Context Budget.

**Verdict:** PASS on the code, on 31 December 2026.

1. The reviewer read both source files, both tests, the token limit of the notes and every caller of it, and ran no tests.
2. Does the notes' own limit hold alone? Yes. Each of the five places that ask the model for a note asks the token limit first, and that limit has room for a full day.
3. Is a paid provider loosened? No. Such providers have a gate of their own that counts money and does not look at this sum. The metered calls of the queue stay counted, and so do all other callers.
4. With the context layers switched off the notes count as before.
5. Both limits forget their count at a restart, so nothing gets worse there.
6. One wish: the comment said that every such caller holds a token limit, which is not true for notes about the owner's own messages. The sentence was added to the comment and to this record. The reviewed code did not change otherwise.
7. After the reading one line of the unit test was written differently, so that without the change it fails on its assertion and not on a plain error. The program code is the one that was read.

Tier 1. Runtime file: src/monitoring/LlmQueue.ts, src/commands/server.ts. Test file: tests/unit/LlmQueue.test.ts, tests/e2e/context-layer-chunks-alive.test.ts.

- **Harm removed.** While an agent works, a small model writes a short note of its recent work, so that the agent finds its place again when its context is shortened. These notes go through a queue that other background work uses too. The queue counts an assumed price for each call and stops all background work at a daily sum. A few hundred notes reached it, and then every note stopped until the next day began or the server was restarted. Agents continued with old notes.
- **Smallest change.** A caller can say that it has its own daily token limit. Its calls then neither count against the shared sum nor stop at it. The notes say so, and only where they really have such a limit.
- **Left out on purpose.** The shared sum itself, the share of it kept for a person's requests, the number of calls at the same time, the notes' own token limit, how often a note is written and what it holds.
- **Over-block and under-block.** More notes can be written on a busy day, on the subscriptions that are used already.
- **Failure.** If the notes reach their own token limit, they stop as before and are counted as deferred.
- **Does the server wait?** None.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each computer has its own queue and its own limits, as before.
- **External surfaces.** None.
- **Rollback.** Revert the commit. Nothing is stored.
- LIVE: after the installation: more than 300 notes since the start of the server and notes still being written; then the setting in the Studio's own file can go back

### Seen before

- **Searched:** every use of the shared queue, the limits on the way from a session to its note, and earlier changes to the note writer.
- **Found:** an earlier change raised the notes' own token limit, because it had silenced them once. It did not look at the second limit, in the queue.
- **Differs:** this change does not raise the second limit. It takes the notes out of it, since they have their own.

### Constitution check

One completed run, 113 standards, four possible points, answered here. The code stays; two texts of this record were corrected.

- **A caller only has to say that it has its own limit.** True for the option itself: it is a promise, and its comment says what it promises. Three callers use it, all in one file. Two exist only together with the token limit, and the third sets it only while that limit is there. A tested case shows that the summaries still stop at it. Wrapping the queue around every kind of limit would be more code than the change.
- **Thirty notes a minute for each conversation.** That ceiling is older and is not touched. It is not the subject here, and it did not cause the silence.
- **Does everything come to an end?** Everything the server starts by itself asks the token limit first. Notes about the owner's own messages do not, and did not before; each needs a message that a person typed, so they cannot feed themselves. The first text said "any loop" without this difference and is corrected.
- **The conclusion promised a daily limit for every note.** Right. It now names the notes that have none by the day, and that the count begins anew after a restart.

### Framework generality

The notes are written for claude-code and codex-cli conversations alike, through the same queue. Both keep getting them.
