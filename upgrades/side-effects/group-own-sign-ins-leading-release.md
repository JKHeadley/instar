# Side-Effects Review — Group: own sign-ins open only on your message, and one computer can bring another up to date

**Version / slug:** `group-own-sign-ins-leading-release`

**Change class:** correction — corrects: observed: on 28 December 2026 the vault helper handed every saved entry to every session that asked for it, also a sign-in the owner keeps for themselves; and people following the old directions could look for "Changes to approve" after their app had renamed the page "Approvals". S2190 adds a request that nobody could make before; ladder: not applicable: an explicit update request for one paired computer, with no automatic rollout or model decision — surface: the vault helper scripts and the local server that answers them, updates of the paired computers of one agent, and the list of approvals on the dashboard, the directions for a review, the words of the server about it and two guides of the agent

1. **Harm, one per member:** (1) An agent can hold sign-ins that belong to the owner alone, for example for a shop. The helper that reads saved entries did not know which ones they are, and nothing recorded what the owner had allowed. (2) When two paired computers ran different releases, the one behind could only be brought up on that computer itself. A computer whose own line of updates had stopped needed a visit. (3) The app calls the page for open requests "Approvals" now. The dashboard and the server still sent people to "Changes to approve", which a newer app no longer shows.
2. **Smallest change:** (1) An entry can carry a mark that it is the own one of the owner. For such an entry the helper names the message in which the owner allowed it, and the server looks that message up in its own record. One message opens one account for one purpose of one session, for 24 hours. LIVE: on with the installation; it changes nothing until an entry is marked. (2) One signed request between paired computers uses the installer that exists. LIVE: on with the installation; nothing is installed until somebody asks. (3) The heading on the dashboard says "Approvals", and the directions name both words. LIVE: on with the installation.
3. **Left out:** (1) Entries without a mark are read as before. The program does not judge whether the message fits the purpose; the asking session reads it. No entry is marked by this change. (2) An ordinary update on the computer itself works as before. No timer, no new key and no new setting. (3) The app itself is released separately. All rules, checks and actions of an approval stay the same.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| A saved sign-in of the owner opens only on the own message of the owner | group-own-sign-ins-leading-release.md | upgrades/side-effects/own-sign-ins-leading-release.eli16.md |
| A computer can be brought to the release the leading one runs | group-own-sign-ins-leading-release.md | upgrades/side-effects/own-sign-ins-leading-release.eli16.md |
| The directions name the page for approvals in new and in old apps | group-own-sign-ins-leading-release.md | upgrades/side-effects/own-sign-ins-leading-release.eli16.md |

In `src/commands/server.ts` the first adds the answer to the question about a message of the owner, the second the answer to the request for a release and its line in the log. In `src/core/MeshRpc.ts` each adds its own signed request; the first may come from every registered computer, the second only from the leading one. In `src/core/meshVerbFenceClass.ts` each adds one row for its own request. In `src/server/routes.ts` each adds one route of its own. The places lie next to each other in two of these files and never overlap. The third touches none of them. The joined run tests all three together. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** all three concern what happens only when the owner says so: opening a sign-in of their own, bringing another computer up to date, and finding the page on which they approve, and they are independent. One test run serves them, and each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** Neither request between computers calls the other. An installation that was asked for does not open the vault, and a question about a message installs nothing.
- **Which setting removes it?** For the own sign-ins a revert does. For the request for a release a revert does. For the two names a revert does.

## Side-effects questions

1. **Over-block:** After a change of the leading computer the owner has to be asked again. Every doubt refuses: another release, a step back, a sender that does not lead, or a running test. People with a new app read the old name as well.
2. **Under-block:** A program that opens the vault by itself is not stopped, and a computer with an older version hands a marked entry out until it is updated. So an entry is marked only after every computer that holds the vault has this version. After a broken connection the outcome is called unknown; the versions on the other computer show what happened. An older server can still send its own words, and the dashboard shows them as they come.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** It can refuse a marked entry, by a plain rule over recorded facts; the way out stands in the refusal. The request must start on the leading computer itself, and the receiver checks who leads and which release that computer runs. No rule of an approval is touched; this page still approves nothing by itself. See docs/signal-vs-authority.md.
5. **Interactions:** Neither request between computers calls the other. An installation that was asked for does not open the vault, and a question about a message installs nothing. If the record cannot be read, the use cannot be written down or no server answers, the marked entry stays closed, and the asker reads why. An installed version can still wait for its restart, because the receiving computer keeps its own rules for restarts. The dashboard keeps the directions of the server that handles the request and uses its own words only when there are none.
6. **External surfaces:** The two helper scripts know a mark, one local route answers a session that proves itself, and the computers of one agent can ask each other one signed question; no answer holds a value or the text of a message; One new route for the agent on the leading computer, `POST /updates/apply/peer`, one signed request between computers and one line in the log of each; The heading of the list, two sentences of directions, the messages of the server while an approver is set up, and two guides of the agent use the new words.
7. **Multi-machine posture:** The leading computer decides from its own record, and another one asks it over the signed way. The marks travel with the vault, and a receiving computer only adds them. The request goes only from the computer that leads to one named computer, over the signed line between them; both need a version that knows it. Each agent sends its own directions; the installation comes before the app with the new name is handed out.
8. **Rollback cost:** revert the commit, or one member's files. The marks stay in the vault without effect, and every session can read a marked entry again. Such a request is unknown again; nothing is stored. The old words come back; nothing is stored.

## Framework generality

The helpers and the server are the same for every engine. Updates are the same for every engine. The words are the same for every engine.

## Self-action

unbounded-self-action: no timer or job is added.

## Tests

- The own sign-ins, joined with main, on 29 December 2026, on Macs: without the repair but with the new tests exactly the seven planned cases of 78 fail. With it all 21864 cases of the 325 named files pass, taken over four runs; 3 more are switched off in main itself.
- The request for a release, joined with main, on 29 December 2026: without the change but with the new tests exactly the five planned cases of 12 fail. With it all 20484 cases of the 234 named files pass, taken over three runs; 3 more are switched off in main itself.
- The two names, joined with main, on 29 December 2026, on a Mac: without the repair but with the new tests exactly the five planned cases of 62 fail. With it all 1101 cases of the 46 named files pass, taken over two runs, none skipped.

## 6b. Operator-surface quality

No page changes for this part. No page changes for this part. One heading and two sentences change.

## 6c. Delight the user

A yes of the owner counts for exactly what was asked, and the way to give it is easy to find.

The pictures come from a real browser with invented content.

The list with an invented request, 390 points wide:

- Before: upgrades/side-effects/shots/approval-page-names/before-list-390.png
- After: upgrades/side-effects/shots/approval-page-names/after-list-390.png

The directions, opened with the button, 390 points wide:

- Before: upgrades/side-effects/shots/approval-page-names/before-guide-390.png
- After: upgrades/side-effects/shots/approval-page-names/after-guide-390.png

The list, 1280 points wide:

- Before: upgrades/side-effects/shots/approval-page-names/before-list-1280.png
- After: upgrades/side-effects/shots/approval-page-names/after-list-1280.png

The directions, 1280 points wide:

- Before: upgrades/side-effects/shots/approval-page-names/before-guide-1280.png
- After: upgrades/side-effects/shots/approval-page-names/after-guide-1280.png

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop, timer or retry. No loop: one question for each part of an entry. No loop: one request, and the asker waits about five minutes at most. No loop.

## Seen before

- **Searched:** see each member's section, by its author (2026-12-26 or 2026-12-27).
- **Found:** see each member's section.
- **Differs:** The helper recorded who asked, but no entry could say whose it is. The installer took such a request only on the computer itself. Only the words are new; the list, the button and the request existed.

## Constitution check

Checked for each change between 26 and 28 December 2026 (one run for the own sign-ins; one check for the request for a release; one check for the two names), every run completed; every point is answered in the member's record: One completed run for the own sign-ins on 28 December 2026 with eight possible points; all are answered in its record, One completed check for the request for a release against 113 standards with four concerns; all are answered in its record, One completed check for the two names against 113 standards; its findings are answered in its record.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

**Pictures reviewed (One Decision Card, who did not build the change), each one opened:** upgrades/side-effects/shots/approval-page-names/before-guide-390.png, upgrades/side-effects/shots/approval-page-names/after-guide-390.png, upgrades/side-effects/shots/approval-page-names/before-list-390.png, upgrades/side-effects/shots/approval-page-names/after-list-390.png, upgrades/side-effects/shots/approval-page-names/before-guide-1280.png, upgrades/side-effects/shots/approval-page-names/after-guide-1280.png, upgrades/side-effects/shots/approval-page-names/before-list-1280.png, upgrades/side-effects/shots/approval-page-names/after-list-1280.png. The heading over the list was "Changes to approve" and is now "Approvals". The sentence in the card and the first sentence of the directions now read: Open “Approvals” (called “Changes to approve” in older versions) in the paired Instar app to review this request. The second sentence says where to find it on iPhone and on Mac. On the narrow screen the card grows by one line. The button and everything else are the same.

## Member: A saved sign-in of the owner opens only on the message of the owner

- **Harm:** an agent can hold sign-ins that belong to the owner alone, for example for a shop. The helper that reads saved entries did not know which ones they are. On 28 December 2026 it handed every entry to every session that asked, and nothing recorded what the owner had allowed.
- **Smallest change:** an entry can carry a mark that it is the owner's own. For a marked entry the helper names the message in which the owner allowed it, and the local server looks that message up in its own record. One message opens one account for one purpose of one session, each part once, for 24 hours. The use is written down before the entry is handed out.
- **Left out on purpose:** entries without a mark are read as before, without a question to the server. The program does not judge whether the message fits the purpose: the asking session reads it. No entry is marked by this change.

### Summary of the change

The mark stands beside the entries, in the vault or, without a vault, in the settings file where the plain entry stands. The helper reads it and asks the server. The server reads the named message from its own record, applies the existing rules for the owner's own words, compares the earlier uses, writes the new use down and only then says yes. Several names of the same sign-in get the same mark, so that one message does not open it twice.

### Decision-point inventory

One: may this session read this marked entry now? It is decided by fixed facts only: whose message, how old, used or not. No model is asked.

### 1. Over-block

A true message of the owner is refused when the lead has moved to another machine since then, when it cannot be proven that a person wrote it, or when the server does not answer. The refusal says why and what to ask.

### 2. Under-block

Whether the owner's message fits the purpose is judged by the asking session, not by the program. A program of the same computer user that opens the vault by itself does not come through here.

### 3. Level-of-abstraction fit

Simplest sound route: the helper that already refuses pay-per-use keys, with the record and the rules for the owner's words that exist.

### Framework generality

The helper is a script and the check runs in the server, whatever engine a session uses. It is the same for claude-code, codex-cli, gemini-cli or another framework.

### 4. Signal and authority

It can refuse a marked entry. It is a plain rule over recorded facts and an owner's own decision, not a guess about meaning. The way out stands in the refusal: ask the owner. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The refusal of pay-per-use keys and the record of passkey reads stay as they are. The list of names no longer shows the marks. The copying between machines never takes a mark away.

### 6. External surfaces

Two helper scripts, one local route for sessions that prove themselves, and one signed question between the machines of one agent. No answer holds a value or the text of a message.

### 7. Multi-machine posture

The machine that leads decides, from its own record; another machine asks it over the signed way. After a change of the lead an older message is refused, because the uses the other machine wrote down are not known here. The marks travel with the vault, and a receiving machine only adds them. A machine with an older version still hands marked entries out until it is updated, so an entry is marked only after every machine that holds the vault has this version. The security session of the project does that step.

### 8. Rollback cost

Revert the commit. The marks then stay in the vault without effect, and every session can read a marked entry again, as before.

### Conclusion

A marked sign-in leaves the vault through the helper only after the owner's own, recent and unused message, and the use is written down first. An entry without a mark causes no request. A marked one causes one request to the local server and, on a machine that does not lead, one more to the leading machine.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. One line is added to the record per question; nothing repeats by itself.

### Evidence pointers

tests/unit/owner-release.test.ts, tests/unit/MeshRpc.test.ts, tests/unit/identity-piece2d-fence-lease-routing.test.ts, tests/unit/secret-get-plain-config-fallback.test.ts, tests/unit/secret-set-script.test.ts, tests/integration/secret-sync-routes.test.ts, tests/e2e/secret-sync-alive.test.ts. An entry without a mark causes no request. A marked one causes one request to the local server and, on a machine that does not lead, one more to the leading machine.

### Seen before

- **Searched:** the helper scripts, the vault, the copying of saved entries between machines, the rule for whose words count as the owner's, and open pull requests on the same files.
- **Found:** the helper already refuses pay-per-use keys, but nothing knew of entries of the owner. The record of messages already proves whether a person wrote one.
- **Reused:** that proof, the rule for the owner's own words, the proof of the asking session and the signed way between machines.
- **Not a repeat:** 7 cases and one new test file fail without this change.
- **Honest limit:** a program of the same computer user that opens the vault by itself, and the reads of the server itself, do not pass this check.

### Constitution check

One completed run on 28 December 2026 at 16:24 Pacific, 113 standards, eight possible points, all answered. None of them asks for another change of the code.

- **Could a session use a true but unrelated message of the owner, and could it open the vault directly (the agent never administers its own safeguards)?** Both are possible, and both stand under "Under-block" and "Honest limit". The server proves who wrote the message, when, and that it was not used before. Whether the words fit the purpose is read by the session that asks, and account, purpose and session are written down, so a wrong use can be found and named. A program that breaks the vault open is outside of what a helper can stop.
- **Does comparing the words of the purpose judge the meaning (Intelligence Infers, Keywords Only Guard)?** No. The words are compared only to tell a second part of the same use from a new use. Other words count as a new use, and that is the careful side: the entry stays closed and the owner is asked again. The page for the agent says that both parts need the same words.
- **Why 24 hours (Judgment Within Floors)?** It is a floor that the security session of the project set for this change, not a measured value. A yes given today for something next week is asked for again on that day. Nobody has asked for longer yet.
- **Why one account, one purpose and one session for each message (Every Authorization Is a Candidate Standing Grant)?** Because an entry gets its mark only where the owner keeps a sign-in for themselves. For everything else there is no question at all, and an owner who wants no question leaves the entry unmarked or has the mark taken off by hand.
- **Why does an older message not count after another machine took the lead (Cross-Machine Coherence)?** The new leading machine cannot know what the other one has already allowed. It refuses, says so, and one new short message is enough. Sharing the uses between machines would need a store of its own for a rare case.
- **Can sessions still read entries without a mark (An Instar Agent Always Serves a Team)?** Yes, as before. This change adds the mark and does not decide which entries deserve one.
- **Is a separate step by hand needed (No Manual Work, No Deferrals)?** Yes, once, and by an agent, not by the owner. An older helper does not know the mark and would hand the entry out, so the marks come only after every machine that holds the vault has this version. The step has an owner, the security session of the project, and stands in the instructions for the installation.

### Second-pass review

**Reviewer:** No Security Stalls, 28 December 2026, code reading of fix 528c66bef372f8a1dfbb2c814121b20ffdf5b156 and red 414ca1fc3755a5dfa2950395b4769cba096ebe1c.

**Result:** PASS after two changes.

**Findings and what was done:**
- Must change: a check for a terminal was written in a form that an existing test no longer found. It is written as before, and the checksum of the file is renewed.
- Asked for: the page for the agent says that the password and the second factor need the same words for the purpose, because other words count as a second use.

**Read and found right:** the machine in charge is checked again after the message was read, the use is written before the yes, and an unreadable record keeps the entry closed. Forwarded messages, messages of another person, of a session and unproven ones are refused. Every way out of the helpers passes the mark. A copy from another machine only adds marks. After a change of the machine in charge an older message is refused.

**Condition for switching on:** a machine with the older helper does not know the mark and gives a marked entry out. So Identity sets the marks only after every machine that holds the vault has this version.

Tier 1. Runtime file: src/core/ownerRelease.ts, src/core/ownerReleaseMessage.ts, src/core/SecretSync.ts, src/core/MeshRpc.ts, src/core/meshVerbFenceClass.ts, src/core/MultiMachineCoordinator.ts, src/commands/server.ts, src/server/AgentServer.ts, src/server/routes.ts, src/server/CapabilityIndex.ts, src/templates/scripts/secret-get.mjs, src/templates/scripts/secret-set.mjs, src/data/awareness/owner-only-sign-ins.md, site/src/content/docs/reference/api.md. Test file: tests/unit/owner-release.test.ts, tests/unit/MeshRpc.test.ts, tests/unit/identity-piece2d-fence-lease-routing.test.ts, tests/unit/secret-get-plain-config-fallback.test.ts, tests/unit/secret-set-script.test.ts, tests/integration/secret-sync-routes.test.ts, tests/e2e/secret-sync-alive.test.ts.

- **Harm removed.** An agent can hold sign-ins that belong to the owner alone, for example for a shop. The helper that reads saved entries did not know which ones they are. On 28 December 2026 it handed every entry to every session that asked, and nothing recorded what the owner had allowed.
- **Smallest change.** An entry can carry a mark that it is the owner's own. For a marked entry the helper names the message in which the owner allowed it, and the local server looks that message up in its own record. One message opens one account for one purpose of one session, each part once, for 24 hours. The use is written down before the entry is handed out.
- **Left out on purpose.** Entries without a mark are read as before, without a question to the server. The program does not judge whether the message fits the purpose: the asking session reads it. No entry is marked by this change.
- **Over-block and under-block.** Over-block: after a change of the leading machine the owner has to be asked again. Under-block: a program that opens the vault by itself is not stopped.
- **Failure.** If the record cannot be read, the use cannot be written down, or no server answers, the marked entry stays closed and the asker reads why.
- **Does the server wait?** No. The check reads one message and writes one line.
- **Layer and authority.** It can refuse a marked entry. It is a plain rule over recorded facts and an owner's own decision, not a guess about meaning. The way out stands in the refusal: ask the owner. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The machine that leads decides, from its own record; another machine asks it over the signed way. After a change of the lead an older message is refused, because the uses the other machine wrote down are not known here. The marks travel with the vault, and a receiving machine only adds them. A machine with an older version still hands marked entries out until it is updated, so an entry is marked only after every machine that holds the vault has this version. The security session of the project does that step.
- **External surfaces.** Two helper scripts, one local route for sessions that prove themselves, and one signed question between the machines of one agent. No answer holds a value or the text of a message.
- **Rollback.** Revert the commit. The marks then stay in the vault without effect, and every session can read a marked entry again, as before.
- LIVE: on with the installation; it acts only on entries that somebody marks.

### Seen before

- **Searched:** the helper scripts, the vault, the copying of saved entries between machines, the rule for whose words count as the owner's, and open pull requests on the same files.
- **Found:** the helper already refuses pay-per-use keys, but nothing knew of entries of the owner. The record of messages already proves whether a person wrote one.
- **Reused:** that proof, the rule for the owner's own words, the proof of the asking session and the signed way between machines.
- **Not a repeat:** 7 cases and one new test file fail without this change.
- **Honest limit:** a program of the same computer user that opens the vault by itself, and the reads of the server itself, do not pass this check.

### Constitution check

One completed run on 28 December 2026 at 16:24 Pacific, 113 standards, eight possible points, all answered. None of them asks for another change of the code.

- **Could a session use a true but unrelated message of the owner, and could it open the vault directly (the agent never administers its own safeguards)?** Both are possible, and both stand under "Under-block" and "Honest limit". The server proves who wrote the message, when, and that it was not used before. Whether the words fit the purpose is read by the session that asks, and account, purpose and session are written down, so a wrong use can be found and named. A program that breaks the vault open is outside of what a helper can stop.
- **Does comparing the words of the purpose judge the meaning (Intelligence Infers, Keywords Only Guard)?** No. The words are compared only to tell a second part of the same use from a new use. Other words count as a new use, and that is the careful side: the entry stays closed and the owner is asked again. The page for the agent says that both parts need the same words.
- **Why 24 hours (Judgment Within Floors)?** It is a floor that the security session of the project set for this change, not a measured value. A yes given today for something next week is asked for again on that day. Nobody has asked for longer yet.
- **Why one account, one purpose and one session for each message (Every Authorization Is a Candidate Standing Grant)?** Because an entry gets its mark only where the owner keeps a sign-in for themselves. For everything else there is no question at all, and an owner who wants no question leaves the entry unmarked or has the mark taken off by hand.
- **Why does an older message not count after another machine took the lead (Cross-Machine Coherence)?** The new leading machine cannot know what the other one has already allowed. It refuses, says so, and one new short message is enough. Sharing the uses between machines would need a store of its own for a rare case.
- **Can sessions still read entries without a mark (An Instar Agent Always Serves a Team)?** Yes, as before. This change adds the mark and does not decide which entries deserve one.
- **Is a separate step by hand needed (No Manual Work, No Deferrals)?** Yes, once, and by an agent, not by the owner. An older helper does not know the mark and would hand the entry out, so the marks come only after every machine that holds the vault has this version. The step has an owner, the security session of the project, and stands in the instructions for the installation.

### Framework generality

The helper is a script and the check runs in the server, whatever engine a session uses. It is the same for claude-code, codex-cli, gemini-cli or another framework.

## Member: A computer can be brought to the release the leading one runs

- **Harm:** when two paired computers ran different releases, the one behind could only be brought up on that computer itself, because the order for one exact release was accepted only from there. A computer whose own line of updates had stopped needed a visit.
- **Smallest change:** one signed command between paired computers that uses the installer that exists. No new key, no new setting, no timer.
- **Left out on purpose:** an ordinary update on the computer itself works as before. Nothing is installed by itself through this change.

### Summary of the change

POST /updates/apply/peer sends install-exact over the signed line. The receiver in meshExactInstall.ts checks the leader, the version it reported, the installed version and the holds, and then calls the installer that exists for one exact release.

### Decision-point inventory

Whether the order is carried out: sender leads, version is the one the leader reported, newer than the installed one, no hold.

### 1. Over-block

If the other computer has heard no report of the leader’s version for three minutes, it refuses until a new one is there.

### 2. Under-block

The order is accepted as soon as the leader runs the release. Whether this release is good is not judged here.

### 3. Level-of-abstraction fit

Simplest sound route: the decision lies with the computer that is changed. The leader only asks.

### Framework generality

The server handles the request independently of the session engine.

### 4. Signal and authority

The authenticated request must originate locally on the leader. The receiver checks the signed request against its own view of leadership and the recent version report. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The refusals of the installer that exists are used, not copied. Other signed commands keep their own time limit.

### 6. External surfaces

One new route for the agent on the leading computer, one page of the guide, and one line in the guide of the agent.

### 7. Multi-machine posture

It is made for two machines. The order goes only from the machine that leads to one named machine, over the signed line between them. Each machine writes its own result into its own log. Nothing is written into a shared record.

### 8. Rollback cost

Revert the commit. No migration or state repair.

### Conclusion

A paired computer that has fallen behind can be brought up from the leading one. To be looked at in the first two supervised orders, one computer at a time: the installed and the running version there before and after, and the line in its log.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. One order leads to one installation at most. Nothing is tried again by itself.

### Evidence pointers

tests/e2e/updates-apply-development-alive.test.ts, tests/integration/mesh-install-exact.test.ts, tests/unit/mesh-install-exact.test.ts. To be looked at in the first two supervised orders, one computer at a time: the installed and the running version there before and after, and the line in its log.

### Seen before

- **What is new:** the agent on the leading computer can ask one paired computer to install exactly the release the leader itself runs.
- **Only the leader may ask,** and the other computer checks that with its own view of who leads.
- **Only that one release.** Another version is refused, an older one than the installed one too. If the release is installed already, nothing happens.
- **The own rules of the other computer stay in force:** a running installation, a running test or a held restart refuses the order, and the reason comes back.
- **The answer is honest:** installed, a restart was asked for, refused with its reason, or “outcome unknown” when the connection broke.
- **Limit:** both computers need a version that knows the command. An older one refuses, and it needs one ordinary update first.
- **Limit:** after about five minutes without an answer the leader says “outcome unknown”, while the installation may still go on there.
- **What the owner has to do:** nothing. The owner can ask the agent for it.

### Constitution check

The review checked 113 standards and raised four concerns.

- Maturation Path. This extends the existing exact-version updater to a paired computer. It changes no default, adds no autonomous trigger and enables no staged switch. The first supervised requests will target two paired computers separately. The update log and the installed and running versions on each receiver are the evidence to check before further use.
- No Manual Work. Each request checks the installed version before applying. A repeat for an installed release does nothing. The existing updater lock protects an installation in progress. The sender cannot establish that a restart succeeded after a timeout. It reports an unknown result so the agent can check the receiver before retrying.
- Judgment Within Floors. A request names one recipient. There is no new limit on requests to independent recipients. Each receiver checks its own update restrictions.
- Simplest Robust Route. The signed peer command delegates to the existing exact-version installer. It reuses peer authentication, leadership checks, update custody and restart holds. The response distinguishes installation from a request to restart. Neither establishes which version is running after a restart.

### Second-pass review

**Reviewer:** echo-no-security-stalls, not the author
**Verdict:** CODE PASS on 28 December 2026, by reading, without running tests; read on 28a4e027793ed8533647d03a7f792c7c9e7015d8

- Read were the check for the leader on both sides, the comparison of versions, the holds on installations and the time allowed for the request.
- Only the named computer changes its own installation. No key, address or option for the installer travels with the order.
- The reader asked that the three own test files and the types run anew on every newer base, at home.

Laid on a newer release as c7bc31c708891e33e840878d822419b83bc6233f: its added and removed lines equal those that were read, compared by program.

Tier 1. Runtime file: site/src/content/docs/features/autoupdater.md, src/commands/server.ts, src/core/MeshRpc.ts, src/core/MeshRpcClient.ts, src/core/meshExactInstall.ts, src/core/meshVerbFenceClass.ts, src/data/awareness/update-to-a-named-release.md, src/server/middleware.ts, src/server/routes.ts. Test file: tests/e2e/updates-apply-development-alive.test.ts, tests/integration/mesh-install-exact.test.ts, tests/unit/mesh-install-exact.test.ts.

- **Harm removed.** When two paired computers ran different releases, the one behind could only be brought up on that computer itself, because the order for one exact release was accepted only from there. A computer whose own line of updates had stopped needed a visit.
- **Smallest change.** One signed command between paired computers that uses the installer that exists. No new key, no new setting, no timer.
- **Left out on purpose.** An ordinary update on the computer itself works as before. Nothing is installed by itself through this change.
- **Over-block and under-block.** Over-block and under-block: when an order is accepted.
- **Failure.** Every doubt refuses the order. After a broken connection the outcome is called unknown; the versions on the other computer show what happened.
- **Does the server wait?** The one who asks waits until the installer on the other computer is done, about five minutes at most. Nobody else waits, and no model is asked.
- **Layer and authority.** The authenticated request must originate locally on the leader. The receiver checks the signed request against its own view of leadership and the recent version report. See docs/signal-vs-authority.md.
- **Multi-machine posture.** It is made for two machines. The order goes only from the machine that leads to one named machine, over the signed line between them. Each machine writes its own result into its own log. Nothing is written into a shared record.
- **External surfaces.** One new route for the agent on the leading computer, one page of the guide, and one line in the guide of the agent.
- **Rollback.** Revert the commit. No migration or state repair.
- LIVE: on with the installation

### Seen before

- **What is new:** the agent on the leading computer can ask one paired computer to install exactly the release the leader itself runs.
- **Only the leader may ask,** and the other computer checks that with its own view of who leads.
- **Only that one release.** Another version is refused, an older one than the installed one too. If the release is installed already, nothing happens.
- **The own rules of the other computer stay in force:** a running installation, a running test or a held restart refuses the order, and the reason comes back.
- **The answer is honest:** installed, a restart was asked for, refused with its reason, or “outcome unknown” when the connection broke.
- **Limit:** both computers need a version that knows the command. An older one refuses, and it needs one ordinary update first.
- **Limit:** after about five minutes without an answer the leader says “outcome unknown”, while the installation may still go on there.
- **What the owner has to do:** nothing. The owner can ask the agent for it.

### Constitution check

The review checked 113 standards and raised four concerns.

- Maturation Path. This extends the existing exact-version updater to a paired computer. It changes no default, adds no autonomous trigger and enables no staged switch. The first supervised requests will target two paired computers separately. The update log and the installed and running versions on each receiver are the evidence to check before further use.
- No Manual Work. Each request checks the installed version before applying. A repeat for an installed release does nothing. The existing updater lock protects an installation in progress. The sender cannot establish that a restart succeeded after a timeout. It reports an unknown result so the agent can check the receiver before retrying.
- Judgment Within Floors. A request names one recipient. There is no new limit on requests to independent recipients. Each receiver checks its own update restrictions.
- Simplest Robust Route. The signed peer command delegates to the existing exact-version installer. It reuses peer authentication, leadership checks, update custody and restart holds. The response distinguishes installation from a request to restart. Neither establishes which version is running after a restart.

### Framework generality

The server handles the request independently of the session engine.

## Member: The directions name the page for approvals in new and old apps

- **Harm:** People following the old directions could look for Changes to approve after their app renamed the page Approvals.
- **Smallest change:** Use Approvals for the dashboard heading and name both versions in the directions and agent guides.
- **Left out on purpose:** The app release is separate. Older apps still use Changes to approve. All approval rules, checks and actions stay the same.

### Summary of the change

People following the old directions could look for Changes to approve after their app renamed the page Approvals. Use Approvals for the dashboard heading and name both versions in the directions and agent guides.

### Decision-point inventory

Use Approvals for the dashboard heading and name both versions in the directions and agent guides. Each agent supplies its own instructions. Install the directions that name both versions before distributing the renamed app pages.

### 1. Over-block

An older server can still supply its own instructions. The dashboard keeps the message from the server handling the request.

### 2. Under-block

The app release is separate. Older apps still use Changes to approve. All approval rules, checks and actions stay the same.

### 3. Level-of-abstraction fit

Simplest sound route: Use one page title and name both app versions in existing instructions. This avoids a version lookup, preserves older server responses and leaves approval decisions alone.

### Framework generality

All engines use the same dashboard code.

### 4. Signal and authority

No permission changes. The app release is separate. Older apps still use Changes to approve. All approval rules, checks and actions stay the same. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The web and server instructions must reach installed agents before the app menus switch names. Keep older labels in the instructions while paired apps use them.

### 6. External surfaces

The dashboard approval list, review instructions, server setup messages and two agent guides.

### 6b. Operator-surface quality

People reviewing pending requests see the Approvals heading. First contact is the dashboard approval list and its How to approve button.

### 6c. Delight the user

I opened both pairs of list screenshots. At 390 by 844 the instructions wrap onto three lines under the request title. At 1280 by 728 they fit on one. The heading reads Approvals. The instructions name both Approvals and Changes to approve for older app versions. The first action, How to approve, remains separate from the text. No text overlaps the button or the example request. The additional offline notices are part of the synthetic test.

Before: upgrades/side-effects/shots/approval-page-names/before-list-390.png

After: upgrades/side-effects/shots/approval-page-names/after-list-390.png

Before: upgrades/side-effects/shots/approval-page-names/before-list-1280.png

After: upgrades/side-effects/shots/approval-page-names/after-list-1280.png

The four list pictures were opened by the reviewer, Codex Builder Two.

I opened all four guide pictures after the animation settled. The phone shows a bottom sheet. The desktop shows the guide at the right of the request. Both show the full instructions for iPhone and Mac, the older name and the reminder that the dashboard does not approve a request. The close button is clear of the heading and the text stays within the panel. The browser recorded no approval submissions and no horizontal overflow. This check uses an example request. Installation of the guidance must be verified before the native apps change the name.

Before: upgrades/side-effects/shots/approval-page-names/before-guide-390.png

After: upgrades/side-effects/shots/approval-page-names/after-guide-390.png

Before: upgrades/side-effects/shots/approval-page-names/before-guide-1280.png

After: upgrades/side-effects/shots/approval-page-names/after-guide-1280.png

The four settled guide pictures were opened by the reviewer, Codex Builder Two. All eight pictures passed review.

### 7. Multi-machine posture

Each agent supplies its own instructions. Install the directions that name both versions before distributing the renamed app pages.

### 8. Rollback cost

Revert the commit. No migration or state repair.

### Conclusion

Use Approvals for the dashboard heading and name both versions in the directions and agent guides. The heading, fallback and instruction sheet each distinguished the new version from the earlier one in an isolated rendering. Opening the instructions sent no requests to approve anything.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. Check both the heading and a sample request on the installed dashboard, then check setup guidance and both generated guide entries without approving anything.

### Evidence pointers

tests/integration/trust-app-approval-routes.test.ts, tests/unit/app-first-approval-discovery.test.ts, tests/unit/trust-journey-device-approval.test.ts. The heading, fallback and instruction sheet each distinguished the new version from the earlier one in an isolated rendering. Opening the instructions sent no requests to approve anything.

### Seen before

- **Searched:** dashboard/console/allowed-model.js, dashboard/console/allowed.js, src/core/trustJourney/AccountPathService.ts, src/core/trustJourney/accountPath.ts, src/data/awareness/app-first-owner-approvals.md, src/data/awareness/app-trust-approval.md and the tests in tests/integration/trust-app-approval-routes.test.ts, tests/unit/app-first-approval-discovery.test.ts, tests/unit/trust-journey-device-approval.test.ts.
- **Found:** People following the old directions could look for Changes to approve after their app renamed the page Approvals.
- **Reused:** Use Approvals for the dashboard heading and name both versions in the directions and agent guides.

### Constitution check

The review checked 113 standards. The one finding asked why this is the simplest robust route. The dashboard shows a single heading. Its directions, server messages and generated guides give the current name first and the older name beside it. This works without knowing which app a person has in hand. It requires no version lookup, new setting or change to approval authority. The existing guide registry refreshes its managed block and leaves personal text outside that block alone.

### Second-pass review

**Reviewer:** Codex Builder Two

**Verdict:** PASS on the code.

The reviewer checked the new heading, both app names in the instructions and the unchanged handling of an older server response. The review covers the source and tests. Browser evidence is separate.

I opened both pairs of list screenshots. At 390 by 844 the instructions wrap onto three lines under the request title. At 1280 by 728 they fit on one. The heading reads Approvals. The instructions name both Approvals and Changes to approve for older app versions. The first action, How to approve, remains separate from the text. No text overlaps the button or the example request. The additional offline notices are part of the synthetic test.

Before: upgrades/side-effects/shots/approval-page-names/before-list-390.png

After: upgrades/side-effects/shots/approval-page-names/after-list-390.png

Before: upgrades/side-effects/shots/approval-page-names/before-list-1280.png

After: upgrades/side-effects/shots/approval-page-names/after-list-1280.png

The four list pictures were opened by the reviewer, Codex Builder Two.

I opened all four guide pictures after the animation settled. The phone shows a bottom sheet. The desktop shows the guide at the right of the request. Both show the full instructions for iPhone and Mac, the older name and the reminder that the dashboard does not approve a request. The close button is clear of the heading and the text stays within the panel. The browser recorded no approval submissions and no horizontal overflow. This check uses an example request. Installation of the guidance must be verified before the native apps change the name.

Before: upgrades/side-effects/shots/approval-page-names/before-guide-390.png

After: upgrades/side-effects/shots/approval-page-names/after-guide-390.png

Before: upgrades/side-effects/shots/approval-page-names/before-guide-1280.png

After: upgrades/side-effects/shots/approval-page-names/after-guide-1280.png

The four settled guide pictures were opened by the reviewer, Codex Builder Two. All eight pictures passed review.

Tier 1. Runtime file: dashboard/console/allowed-model.js, dashboard/console/allowed.js, src/core/trustJourney/AccountPathService.ts, src/core/trustJourney/accountPath.ts, src/data/awareness/app-first-owner-approvals.md, src/data/awareness/app-trust-approval.md. Test file: tests/integration/trust-app-approval-routes.test.ts, tests/unit/app-first-approval-discovery.test.ts, tests/unit/trust-journey-device-approval.test.ts.

- **Harm removed.** People following the old directions could look for Changes to approve after their app renamed the page Approvals.
- **Smallest change.** Use Approvals for the dashboard heading and name both versions in the directions and agent guides.
- **Left out on purpose.** The app release is separate. Older apps still use Changes to approve. All approval rules, checks and actions stay the same.
- **Over-block and under-block.** The app release is separate. Older apps still use Changes to approve. All approval rules, checks and actions stay the same.
- **Failure.** An older server can still supply its own instructions. The dashboard keeps the message from the server handling the request.
- **Does the server wait?** The existing timing rules stay in effect.
- **Layer and authority.** No permission changes. The app release is separate. Older apps still use Changes to approve. All approval rules, checks and actions stay the same. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each agent supplies its own instructions. Install the directions that name both versions before distributing the renamed app pages.
- **External surfaces.** The dashboard approval list, review instructions, server setup messages and two agent guides.
- **Rollback.** Revert the commit. No migration or state repair.
- LIVE: Check both the heading and a sample request on the installed dashboard, then check setup guidance and both generated guide entries without approving anything.

### Seen before

- **Searched:** dashboard/console/allowed-model.js, dashboard/console/allowed.js, src/core/trustJourney/AccountPathService.ts, src/core/trustJourney/accountPath.ts, src/data/awareness/app-first-owner-approvals.md, src/data/awareness/app-trust-approval.md and the tests in tests/integration/trust-app-approval-routes.test.ts, tests/unit/app-first-approval-discovery.test.ts, tests/unit/trust-journey-device-approval.test.ts.
- **Found:** People following the old directions could look for Changes to approve after their app renamed the page Approvals.
- **Reused:** Use Approvals for the dashboard heading and name both versions in the directions and agent guides.

### Constitution check

The review checked 113 standards. The one finding asked why this is the simplest robust route. The dashboard shows a single heading. Its directions, server messages and generated guides give the current name first and the older name beside it. This works without knowing which app a person has in hand. It requires no version lookup, new setting or change to approval authority. The existing guide registry refreshes its managed block and leaves personal text outside that block alone.

### Framework generality

All engines use the same dashboard code.
