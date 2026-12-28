# Side-Effects Review — Group: openings of the old dashboard are counted, notices name Devices, answers reach the asker

**Version / slug:** `group-openings-counted-devices-named-answers-reach-the-asker`

**Change class:** correction — corrects: observed: the dashboard could not say how often the owner still opened the older interface; a visit to the public sign-in screen gave no evidence of use; the browser notice named a page that the dashboard now calls Devices; on 27 December 2026 answers of a paired agent to direct letters were moved to new threads and opened in other sessions than the one that had asked — surface: the existing reads of the dashboard and of the machine pool and browser notices and setup messages and the letters that agents send each other

1. **Harm, one per member:** (1) The dashboard could not say how often the owner still opened the older interface. A visit to the public sign-in screen gave no evidence of use. (2) A person who does not recognize a browser could waste time looking for a page called Phones while the browser still has access. (3) A session asked another agent by a direct letter, the answers went to other sessions of ours, and the asking session went on waiting.
2. **Smallest change:** (1) The first successful visible reading of the session list after the sign-in of the owner adds one opening to the day; later refreshes of the same page add nothing. LIVE: on with the installation. (2) The present name of the page in the instructions that exist. LIVE: on with the installation. (3) Before a direct letter leaves, the server writes down that its thread belongs to the addressed agent and that answers go to the asking conversation. LIVE: on with the installation.
3. **Left out:** (1) Why somebody opened the page. A saved general token alone does not count, and neither do automated browser checks or previews. (2) Two lines for agents still carry the earlier name; each changes with its next edit. The address of the page stays. (3) The privacy rule itself: a message of any other agent on that thread is still moved away. A name without a verified pairing claims nothing.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| The old dashboard counts its openings per day, by a verified owner only | group-openings-counted-devices-named-answers-reach-the-asker.md | upgrades/side-effects/openings-counted-devices-named-answers-reach-the-asker.eli16.md |
| The notices send you to the page under its present name | group-openings-counted-devices-named-answers-reach-the-asker.md | upgrades/side-effects/openings-counted-devices-named-answers-reach-the-asker.eli16.md |
| Before a direct letter leaves, its thread is kept for the addressed agent | group-openings-counted-devices-named-answers-reach-the-asker.md | upgrades/side-effects/openings-counted-devices-named-answers-reach-the-asker.eli16.md |

The old dashboard count and the answers of paired agents both change `src/server/routes.ts`, in different routes. The joined run tests both together. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** one counts how often the owner still opens the old dashboard, one names the page as the dashboard does, and one brings an answer back to the session that asked, and they are independent. One test run serves them, and each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; no member reads what another one writes.
- **Which setting removes it?** For the count of openings a revert does. For the notices a revert does. For the letters a revert does.

## Side-effects questions

1. **Over-block:** The count of openings needs a verified sign-in of the owner, so a page opened with a saved token is not counted. A new page name in a notice cannot stop a setup. No letter is refused or held because its thread is kept for an agent.
2. **Under-block:** If the disk refuses the write and the server restarts before the next one, that day can read as zero; the count alone never decides whether a page goes. The two lines for agents can still say Phones until their next edit. A letter to an agent without a verified pairing still gets its answer in a conversation of its own.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** The mark gives no right; only a verified owner is counted. The notices give no right. A thread is kept only for an agent whose pairing was verified; an owner on record stays. See docs/signal-vs-authority.md.
5. **Interactions:** The old dashboard count and the answers of paired agents both change `src/server/routes.ts`, in different routes. The session list answers as before; the total exists only when every machine has answered. The notices are delivered as before, with the same keys and settings. A letter to a paired agent opens a silent entry that an answer is awaited, as on the way over the relay; it tells nobody and ends with the answer or by its time.
6. **External surfaces:** One more field in an existing request and in the existing reading of the machine pool; The words of the notices about phones and browsers and of the answers during a setup; The answer of a paired agent in the conversation that asked, in the usual form.
7. **Multi-machine posture:** Each machine keeps its own days; the total needs all of them. Each server writes the words when it makes the notice. Owner and conversation of a thread are written on the machine that sends, with the pairing verified there.
8. **Rollback cost:** revert the commit, or one member's files. The count of openings ends. The notices name the earlier page again. Threads that were kept keep their owner, which is correct; new ones have none again.

## Framework generality

The count of openings belongs to the dashboard server and is the same for every engine. The page name in the notices is the same for every engine. The answer goes to the conversation, whichever engine its session runs on.

## Self-action

unbounded-self-action: no timer or job is added.

## Tests

- The count of openings, joined with main, on 27 and 28 December 2026: without the change but with the new tests 11 of 17 cases of the three test files pass and exactly the six planned ones fail. With it all 739 cases of the 41 named files pass; 10 more are switched off in main itself. Two cases of the queue of resumed sessions now build the server before they play a failed rename; what they demand is unchanged.
- The notices with the new name, joined with main, on 27 December 2026: without the change but with the new tests 45 of 51 cases of the three test files pass and exactly the six planned ones fail. With it all 3858 cases of the 155 named files pass, none skipped.
- The answers of paired agents, joined with main, on 27 and 28 December 2026: without the change but with the new tests 15 of 18 cases of the two test files pass and exactly the three planned ones fail. With it all 420 cases of the 27 named files pass; one more is switched off in main itself.

## 6b. Operator-surface quality

The old dashboard looks the same; only a mark on its first request is new. No page changes with the notices. No page changes with the letters.

## 6c. Delight the user

What was wrong or incomplete is right.

- Screenshots: no visible change — in dashboard/index.html the first visible request for the session list carries a mark and its result is kept in the program of the page; markup, styles, labels and controls are untouched.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop, timer or retry. The count of openings starts nothing. The notices start nothing new. The kept thread starts nothing.

## Seen before

- **Searched:** see each member's section, by its author (2026-12-26 or 2026-12-27).
- **Found:** see each member's section.
- **Differs:** The page existed; nothing recorded its use. The notices existed; the page had been renamed. The way over the relay already kept the thread; the direct way did not.

## Constitution check

Checked for each change on 26 or 27 December 2026 (one run for the count of openings; one run for the notices; one run for the answers of paired agents), every run completed; every point is answered in the member's record: Checked on 27 December 2026 against 113 standards for the count of openings, three points, all answered in the record of the change, One completed run on 27 December 2026 for the notices, two points, both answered in the record of the change, One completed run on 27 December 2026 for the answers of paired agents, two possible points, both answered in the record of the change.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

## Member: You can see how often the old dashboard is opened

- **Harm:** The dashboard could not say how often the owner still opened the older interface. A visit to the public sign-in screen gave no evidence of use.
- **Smallest change:** The first successful visible session list read after owner verification adds one opening to the day. Later refreshes of the same page add nothing.
- **Left out on purpose:** The count cannot tell why someone opened the page. A saved general token alone does not identify an owner. Automated browser checks and preview pages are excluded.

### Summary of the change

The dashboard could not say how often the owner still opened the older interface. A visit to the public sign-in screen gave no evidence of use. The first successful visible session list read after owner verification adds one opening to the day. Later refreshes of the same page add nothing.

### Decision-point inventory

The first successful visible session list read after owner verification adds one opening to the day. Later refreshes of the same page add nothing. Each server keeps its first partial UTC day and up to fifteen recent dates locally. The existing pool read adds only whole days shared by all machines. A machine that cannot answer makes the result unavailable. A day the server slept after installation counts as zero when it returns.

### 1. Over-block

The count cannot tell why someone opened the page. A saved general token alone does not identify an owner. Automated browser checks and preview pages are excluded.

### 2. Under-block

A failed write leaves that day unknown and does not interrupt the dashboard. If the server restarts while the disk still refuses writes, the in-memory warning can be lost and the day may later read as zero. Never rely on this count alone to remove a page.

### 3. Level-of-abstraction fit

Simplest sound route: Observe the existing authenticated request once per document. Retain only dates and totals or an unknown mark.

### Framework generality

The observation belongs to the dashboard server and works independently of which agent framework runs a session.

### 4. Signal and authority

A verified dashboard session or a valid operator proof is required. A marker grants no access. The count never decides whether to remove anything. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The session list still answers as before. The pool must answer for every machine before the reader can use a total.

### 6. External surfaces

The existing dashboard and pool reads carry the observation and the aggregate. The metric page shows the last complete UTC day and a separate fourteen-day total.

### 6b. Operator-surface quality

1. The primary action stays visible. The browser uses the existing refresh after sign-in without adding any controls.
2. No identifiers or raw data appear on the screen. The new request header stays inside the browser request.
3. There is no destructive action or new decision to make.
4. The patch leaves phone and desktop labels, tap targets and layout unchanged. The review compared the source. No new phone screenshot was taken.

### 6c. Delight the user

1. Clear visual hierarchy stays intact because the page renders the same session list.
2. The next action remains opening a session. The browser never asks the owner to report a visit.
3. Spacing and type are unchanged. No banner or loading state was added.
4. The count and any storage warnings stay out of the session list. No raw formatting or identifiers appear.
5. Only the old browser page changes its request. Phone and desktop use the same script. Native applications are unaffected.

Screenshots: no visible change — the change in dashboard/index.html marks the first visible session request and tracks its result in JavaScript. It leaves the markup, styles, labels and controls untouched.

### 7. Multi-machine posture

Each server keeps its first partial UTC day and up to fifteen recent dates locally. The existing pool read adds only whole days shared by all machines. A machine that cannot answer makes the result unavailable. A day the server slept after installation counts as zero when it returns.

### 8. Rollback cost

Revert the commit. No migration or state repair.

### Conclusion

An incomplete day cannot settle a decision about retiring the old interface. The tests cover a failed first poll, repeated polls, an ordinary agent token, owner verification, three sleeping days, twenty days of retention and a failed write. They also check that a missing peer cannot produce a partial total. The queue tests now simulate a failed rename after application startup so that the intended queue write fails. Both checks passed on the Mac mini.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. No autonomous follow-up is started.

### Evidence pointers

tests/unit/legacy-dashboard-opening.test.ts, tests/integration/dashboard-scoped-session-token.test.ts, tests/e2e/dashboard-scoped-session-token-alive.test.ts, tests/integration/reaper-open-work-revival-routes.test.ts. The tests cover a failed first poll, repeated polls, an ordinary agent token, owner verification, three sleeping days, twenty days of retention and a failed write. They also check that a missing peer cannot produce a partial total. The queue tests now simulate a failed rename after application startup so that the intended queue write fails. Both checks passed on the Mac mini.

### Seen before

- **Searched:** Dashboard entry routes, PIN unlock, scoped browser sessions, session list refresh and machine pool reads.
- **Found:** The public page serves before sign-in. Unlock proves access once and cannot count later openings. Neither records daily use.
- **Reused:** The session list poll, owner proof checks, local atomic writer and existing pool read.

### Constitution check

The review checked all 5,607 characters against 113 standards. It raised three points.

**Rule 26 and Purpose Rule 2.** A failed observation is unknown in memory. The next successful write saves that day as unknown, and the pooled total excludes it. A restart before that write loses the warning. A later reading can then undercount, including reporting zero. A second file on the same unwritable disk cannot guarantee recovery. Treating every gap as unknown would also erase genuine days asleep. Operations explicitly accepted this limitation for this observational count. A zero alone cannot establish that the old page can be retired. There is no automatic retirement action.

**Rule 116.** The existing authenticated refresh already reaches every visible legacy page after unlock. Counting public requests would include visits before sign-in. Counting unlocks would miss later openings. The existing refresh and pool reads preserve owner verification, the cross-site refusal, one observation per loaded page and complete machine coverage without another browser request, timer or tracking identifier. The dashboard still works when storage fails.

### Second-pass review

**Reviewer:** Ladder Operations.

**Verdict:** PASS on the code at 3bda6fff with the matching tests at b0d49414, on 27 December. The reviewer read the changes. Test results are separate.

The production lines match the earlier version. Both the session wait policy and the counter remain on the release branch. The first review found a lost opening after a failed request and an unnecessary dependency on a browser header. The revised browser retries after failure and the server can verify owner proof when the header is absent. The final review covered sleeping days, disk failures and the first partial day. The wider route and HTML checks remain due in the joined run.

Operations confirmed code approval for 02d9e90a on 28 December. Two queue tests now construct the application before simulating a failed rename. The assertions are unchanged. The Mini passed the revised route tests. The other 40 files retain their previous results.

Tier 1. Runtime file: dashboard/index.html, src/server/routes.ts, src/server/legacyDashboardDays.ts. Test file: tests/unit/legacy-dashboard-opening.test.ts, tests/integration/dashboard-scoped-session-token.test.ts, tests/e2e/dashboard-scoped-session-token-alive.test.ts, tests/integration/reaper-open-work-revival-routes.test.ts.

- **Harm removed.** The dashboard could not say how often the owner still opened the older interface. A visit to the public sign-in screen gave no evidence of use.
- **Smallest change.** The first successful visible session list read after owner verification adds one opening to the day. Later refreshes of the same page add nothing.
- **Left out on purpose.** The count cannot tell why someone opened the page. A saved general token alone does not identify an owner. Automated browser checks and preview pages are excluded.
- **Over-block and under-block.** The count cannot tell why someone opened the page. A saved general token alone does not identify an owner. Automated browser checks and preview pages are excluded.
- **Failure.** A failed write leaves that day unknown and does not interrupt the dashboard. If the server restarts while the disk still refuses writes, the in-memory warning can be lost and the day may later read as zero. Never rely on this count alone to remove a page.
- **Does the server wait?** No new browser request or timer. The server writes a small local file at startup, on a change of day and after a verified opening. Only the requested count asks other machines for daily totals.
- **Layer and authority.** A verified dashboard session or a valid operator proof is required. A marker grants no access. The count never decides whether to remove anything. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each server keeps its first partial UTC day and up to fifteen recent dates locally. The existing pool read adds only whole days shared by all machines. A machine that cannot answer makes the result unavailable. A day the server slept after installation counts as zero when it returns.
- **External surfaces.** The existing dashboard and pool reads carry the observation and the aggregate. The metric page shows the last complete UTC day and a separate fourteen-day total.
- **Rollback.** Revert the commit. No migration or state repair.
- LIVE: To be looked at after the installation: check the first complete day on the metrics page and compare with the pooled aggregate. Check that a missing machine keeps the number unavailable.

### Seen before

- **Searched:** Dashboard entry routes, PIN unlock, scoped browser sessions, session list refresh and machine pool reads.
- **Found:** The public page serves before sign-in. Unlock proves access once and cannot count later openings. Neither records daily use.
- **Reused:** The session list poll, owner proof checks, local atomic writer and existing pool read.

### Constitution check

The review checked all 5,607 characters against 113 standards. It raised three points.

**Rule 26 and Purpose Rule 2.** A failed observation is unknown in memory. The next successful write saves that day as unknown, and the pooled total excludes it. A restart before that write loses the warning. A later reading can then undercount, including reporting zero. A second file on the same unwritable disk cannot guarantee recovery. Treating every gap as unknown would also erase genuine days asleep. Operations explicitly accepted this limitation for this observational count. A zero alone cannot establish that the old page can be retired. There is no automatic retirement action.

**Rule 116.** The existing authenticated refresh already reaches every visible legacy page after unlock. Counting public requests would include visits before sign-in. Counting unlocks would miss later openings. The existing refresh and pool reads preserve owner verification, the cross-site refusal, one observation per loaded page and complete machine coverage without another browser request, timer or tracking identifier. The dashboard still works when storage fails.

### Framework generality

The observation belongs to the dashboard server and works independently of which agent framework runs a session.

## Member: Browser and phone notices name the Devices page

- **Harm:** A person who does not recognize a browser could waste time looking for a page called Phones while the browser still has access.
- **Smallest change:** Use the current page name in the existing instructions. The two notices already share one location.
- **Left out on purpose:** Delivery and push settings stay as they are. Two internal guide lines still use the earlier name in PostUpdateMigrator.ts at line 1598 and src/data/awareness/instar-documents.md at line 12. Each is left for its next edit.

### Summary of the change

The browser messages now match the dashboard menu.

### Decision-point inventory

The active and removed notices use the same directions. Setup and approval messages agree with them.

### 1. Over-block

Changing a page label in a message cannot block setup.

### 2. Under-block

The checks for approval and removal still apply.

### 3. Level-of-abstraction fit

Simplest sound route: Only the wording changes.

### Framework generality

The dashboard uses the same page name for every assistant.

### 4. Signal and authority

The notice grants no new permission. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

Existing delivery choices still apply.

### 6. External surfaces

The page is called Devices. Its existing address still works.

### 7. Multi-machine posture

Each server supplies the text when it creates the message.

### 8. Rollback cost

Revert the wording and its test expectations together.

### Conclusion

The directions now name the page shown in the dashboard code. The live notice check remains open. Compare the next browser notice with the Devices entry under People. No new browser is needed for this check.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. The same notice keys and delivery settings remain in use.

### Evidence pointers

tests/unit/browser-device-taps.test.ts, tests/unit/throwawayOwnerChat.test.ts and tests/e2e/mobile-pairing-approve-alive.test.ts. Compare the next browser notice with the Devices entry under People. No new browser is needed for this check.

### Seen before

- **Searched:** the server messages, dashboard navigation and browser pairing tests.
- **Who calls it:** browser setup, approval and removal.
- **Reused:** the shared location in the notice text.
- **Not used:** changing the address would break existing links.

### Constitution check

One completed run on 27 December 2026 checked 113 standards and raised two points.

- **No deferrals.** The order covers the words people read. The two agent instructions have their own update paths. The follow-up record for this change names their locations, the owner and the next edit of each as the trigger.
- **Live proof.** The reviewers compared the new wording with the dashboard. A test response cannot prove what a person sees after installation. The owner of this change will compare the next naturally generated active and removed notices with the menu. The live check remains open until those observations are recorded. No one will force a notification or change a delivery preference for this check.

### Second-pass review

**Reviewer:** No Security Stalls read the code. Identity independently checked the words against the dashboard.
**Verdict:** PASS on the code and wording on 27 December 2026.

The revised directions point to the current page. The active and removed notices use the same location. The page address, delivery rules, notice keys, titles and priorities stay unchanged. The pairing button change joins cleanly in a separate set of files.

The final review covers the extra phone and browser instructions and the tap replies. No Security Stalls checked the code and Identity checked the wording. The late decline test verifies the response after approval through the running server. The separately reviewed pairing button change still joins cleanly.

No Security Stalls compared the two revisions on the new base. Every changed line matched the reviewed wording. The pairing button change also joined without a conflict.

Tier 1. Runtime file: src/server/mobileBrowserDevices.ts, mobilePairingApproval.ts, mobilePairingRoutes.ts, mobileOwnerPresenceRoutes.ts, phoneSetupRoutes.ts, src/messaging/ownerChatTap.ts and src/testing/selfActionRegistry.ts. Test file: tests/unit/browser-device-taps.test.ts, tests/unit/throwawayOwnerChat.test.ts and tests/e2e/mobile-pairing-approve-alive.test.ts.

- **Harm removed.** A person who does not recognize a browser could waste time looking for a page called Phones while the browser still has access.
- **Smallest change.** Use the current page name in the existing instructions. The two notices already share one location.
- **Left out on purpose.** Delivery and push settings stay as they are. Two internal guide lines still use the earlier name in PostUpdateMigrator.ts at line 1598 and src/data/awareness/instar-documents.md at line 12. Each is left for its next edit.
- **Over-block and under-block.** Nobody loses access because of the wording change.
- **Failure.** A previously saved notice may still show the old name.
- **Does the server wait?** The change adds no delay or retry.
- **Layer and authority.** The notice grants no new permission. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each server supplies the text when it creates the message.
- **External surfaces.** The page is called Devices. Its existing address still works.
- **Rollback.** Revert the wording and its test expectations together.
- LIVE: on with the installation

### Seen before

- **Searched:** the server messages, dashboard navigation and browser pairing tests.
- **Who calls it:** browser setup, approval and removal.
- **Reused:** the shared location in the notice text.
- **Not used:** changing the address would break existing links.

### Constitution check

One completed run on 27 December 2026 checked 113 standards and raised two points.

- **No deferrals.** The order covers the words people read. The two agent instructions have their own update paths. The follow-up record for this change names their locations, the owner and the next edit of each as the trigger.
- **Live proof.** The reviewers compared the new wording with the dashboard. A test response cannot prove what a person sees after installation. The owner of this change will compare the next naturally generated active and removed notices with the menu. The live check remains open until those observations are recorded. No one will force a notification or change a delivery preference for this check.

### Framework generality

The dashboard uses the same page name for every assistant.

## Member: The answer of a paired agent reaches the session that asked

- **Harm:** on 27 December 2026 a session asked another agent by a direct letter, and the answers went to other sessions of ours. The letter stored its thread without saying whom the thread belongs to and which conversation had asked. When the answer came, the server found a thread with messages and no owner, moved the answer to a new thread, as its privacy rule demands, and a session that knew nothing of the question got it. The asking session went on waiting.
- **Smallest change:** before such a letter leaves, the server writes down that its thread belongs to the addressed agent and that its answers go to the conversation of the asking session. The other way of sending, over the relay, has done the same for a long time.
- **Left out on purpose:** the privacy rule itself: a message of any other agent on that thread is still moved away. Pairing, trust and repeats are unchanged. A name without a verified pairing claims nothing.

### Summary of the change

POST /messages/send looks the addressed name up with resolveVerifiedPeerByName. For exactly one paired agent it calls claimOwner with that fingerprint and, when the thread belongs to it, captureOriginOnSend with the conversation of the asking session, before the letter is handed to the router. A named thread that already holds messages and has no owner is not claimed. A letter that names neither a thread nor an earlier message gets a thread number. ThreadlineRouter is unchanged.

### Decision-point inventory

One, by fixed rules: is there exactly one agent of this name whose pairing was verified on this machine. No text is read and no model is asked.

### 1. Over-block

None. No letter is refused or held because of this change.

### 2. Under-block

A letter to an agent without a verified pairing still has no owner for its thread, and its answer opens a conversation of its own as before. That is on purpose.

### 3. Level-of-abstraction fit

Simplest sound route: the route that takes the letter, because only it knows the asking session, and the same parts that the way over the relay uses.

### Framework generality

The answer goes to the conversation, whichever framework its session runs on: claude-code, codex-cli, gemini-cli or another one.

### 4. Signal and authority

None is added. The thread goes to the agent the letter is addressed to, and only when its pairing is verified; an owner or a conversation on record stays. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The rule that moves a message of another agent works as before, now with an owner to compare with. As on the way over the relay, the letter opens a silent entry that an answer is awaited; it tells nobody and ends with the answer or by its time.

### 6. External surfaces

The answer in the conversation that asked, in the usual form.

### 7. Multi-machine posture

Owner and conversation are written on the machine that sends, with the pairing that was verified there. A pairing only copied from another machine does not count.

### 8. Rollback cost

Revert the commit. Threads that were claimed keep their owner, which is correct; new ones have none again.

### Conclusion

With real routes, stores and router, the answer of a paired agent arrives in the session that asked, also at once, and the messages of others stay outside. One look at the list of paired agents, one at the thread that the letter names, and one small write per letter to a paired agent. No model call, no network.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. The thread is kept for the addressed agent. The answer arrives in the asking conversation; without an answer the silent entry ends by its time.

### Evidence pointers

tests/integration/threadline-relay-send-paired-name.test.ts, tests/e2e/threadline/a2a-local-route-signed-envelope-alive.test.ts. One look at the list of paired agents, one at the thread that the letter names, and one small write per letter to a paired agent. No model call, no network.

### Seen before

- **Searched:** both ways to write to another agent, who writes the owner of a thread, the rule that moves a message, and the open changes at the same files.
- **Found:** the way over the relay writes owner and conversation, the direct way writes neither. The parts that are needed exist already and are used unchanged.
- **Not a repeat:** on main the new tests find the answer in a new session instead of the asking one.
- **Honest limits:** a session without a conversation of its own still cannot be found by the answer. A run that ends after one task is not remembered on the direct way. A letter to an agent whose pairing was not verified on this machine behaves as before. A thread that already holds letters without an owner is not claimed afterwards, because nobody can prove whose they are.

### Constitution check

One completed run on 27 December 2026 at 21:18 Pacific, 113 standards, two possible points:

- **Owner and conversation are kept on the machine that sends (Always a Multi-Machine Entity):** on purpose, and nothing new. This change writes the same two facts as the way over the relay, with the same parts and in the same place. When the conversation itself has moved to another machine, the existing step that hands an answer to a conversation asks for the machine that has it now; that step is unchanged. That a pairing copied from another machine does not count is the existing rule of the pairing itself: a copy says that another machine has verified the agent, not that this one has. Such a letter goes as before, only without the claim.
- **A second conversation that writes on the same thread (least revelation):** the first conversation on a thread stays its place, as on the way over the relay. The alternative, that the last writer takes the thread over, would let any session draw the answers of a running exchange to itself. A thread is one exchange; whoever starts another one leaves the number out and gets a new thread. Before an answer is typed into a conversation, the router still asks who can read there, and that question is unchanged.

### Second-pass review

**Reviewer:** Ladder Operations, a session that did not write the change, read the code on 27 December 2026.

**Verdict:** PASS

1. First round, returned by the session that looks after identity: for a thread number that the letter brings, the first version did not ask whether letters are stored for it, so an old thread without an owner would have been given to the agent addressed now. Repaired: such a thread stays without an owner, and so does one when asking the store fails.
2. The claim is made for the fingerprint of a pairing verified on this machine, never by a name alone or by a directory. An owner or a conversation on record stays.
3. The claim is written before the letter leaves, and a case lets the answer come while the letter is still being handed over.
4. The rule that moves the messages of other agents away is unchanged, and a case shows it at work.

Tier 1. Runtime file: src/server/routes.ts. Test file: tests/integration/threadline-relay-send-paired-name.test.ts, tests/e2e/threadline/a2a-local-route-signed-envelope-alive.test.ts.

- **Harm removed.** On 27 December 2026 a session asked another agent by a direct letter, and the answers went to other sessions of ours. The letter stored its thread without saying whom the thread belongs to and which conversation had asked. When the answer came, the server found a thread with messages and no owner, moved the answer to a new thread, as its privacy rule demands, and a session that knew nothing of the question got it. The asking session went on waiting.
- **Smallest change.** Before such a letter leaves, the server writes down that its thread belongs to the addressed agent and that its answers go to the conversation of the asking session. The other way of sending, over the relay, has done the same for a long time.
- **Left out on purpose.** The privacy rule itself: a message of any other agent on that thread is still moved away. Pairing, trust and repeats are unchanged. A name without a verified pairing claims nothing.
- **Over-block and under-block.** Over-block: none, nothing is refused. Under-block: a letter to an agent without a verified pairing still opens a thread without an owner.
- **Failure.** If the owner cannot be written, the letter still goes, the log says so, and the answer behaves as before. If the send fails or is refused after that, a thread without a letter stays behind, as on the way over the relay; it names only the agent that was addressed.
- **Does the server wait?** None. The two facts are written in the same step, without a model or a network.
- **Layer and authority.** None is added. The thread goes to the agent the letter is addressed to, and only when its pairing is verified; an owner or a conversation on record stays. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Owner and conversation are written on the machine that sends, with the pairing that was verified there. A pairing only copied from another machine does not count.
- **External surfaces.** The answer in the conversation that asked, in the usual form.
- **Rollback.** Revert the commit. Threads that were claimed keep their owner, which is correct; new ones have none again.
- LIVE: on with the installation.

### Seen before

- **Searched:** both ways to write to another agent, who writes the owner of a thread, the rule that moves a message, and the open changes at the same files.
- **Found:** the way over the relay writes owner and conversation, the direct way writes neither. The parts that are needed exist already and are used unchanged.
- **Not a repeat:** on main the new tests find the answer in a new session instead of the asking one.
- **Honest limits:** a session without a conversation of its own still cannot be found by the answer. A run that ends after one task is not remembered on the direct way. A letter to an agent whose pairing was not verified on this machine behaves as before. A thread that already holds letters without an owner is not claimed afterwards, because nobody can prove whose they are.

### Constitution check

One completed run on 27 December 2026 at 21:18 Pacific, 113 standards, two possible points:

- **Owner and conversation are kept on the machine that sends (Always a Multi-Machine Entity):** on purpose, and nothing new. This change writes the same two facts as the way over the relay, with the same parts and in the same place. When the conversation itself has moved to another machine, the existing step that hands an answer to a conversation asks for the machine that has it now; that step is unchanged. That a pairing copied from another machine does not count is the existing rule of the pairing itself: a copy says that another machine has verified the agent, not that this one has. Such a letter goes as before, only without the claim.
- **A second conversation that writes on the same thread (least revelation):** the first conversation on a thread stays its place, as on the way over the relay. The alternative, that the last writer takes the thread over, would let any session draw the answers of a running exchange to itself. A thread is one exchange; whoever starts another one leaves the number out and gets a new thread. Before an answer is typed into a conversation, the router still asks who can read there, and that question is unchanged.

### Framework generality

The answer goes to the conversation, whichever framework its session runs on: claude-code, codex-cli, gemini-cli or another one.
