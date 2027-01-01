# Side-Effects Review — Group: the identity check reads other machines, and the command guard looks first

**Version / slug:** `group-two-checks-look-before-they-judge`

**Change class:** correction — corrects: observed: A machine compared its identity record only with itself, because no other machine had answered.; The guard for destructive commands refused every clean of a work copy, also a dry run, and it refused a deployment only because the local server did not answer. — surface: The record of the machine identity check. and every session whose shell commands pass the guard

1. **Harm, one per member:** (1) A machine could appear to agree with its peers even when no other machine had answered. A difference between the identity keys of two machines could then stay unseen. (2) Work stood still without a danger. A session that wanted to see what a clean would remove was refused, although a dry run removes nothing. While the local server restarted, a deployment was refused, although nothing had been said against it.
2. **Smallest change:** (1) The check uses the signed request between machines that exists already. An active machine that is not revoked may read public fingerprints and epochs, also when re-announcement is off, and the record names each machine that was not read, with the reason. LIVE: to be looked at after the installation, the number of sources read and the list of unread machines on each computer. (2) For a clean the guard asks Git what would go. If every item is named in the command or is known build output, and the work copy belongs to the session, the clean goes on; a dry run goes on everywhere. A server that gives no answer at all is told apart from one that refuses: the command goes on with a notice and a record. LIVE: with the installation.
3. **Left out:** (1) The settings for re-announcement, the older read with a token for recovery, the alarms and the unknown verdict stay as they are. There is no second try over the older read. (2) A setting, a list of exceptions and a question to a person. A clean that also takes ignored files stays refused, and so does the removal of the present folder itself.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| Compare machine identity keys through signed peer reads | group-two-checks-look-before-they-judge.md | upgrades/side-effects/two-checks-look-before-they-judge.eli16.md |
| The command guard asks what a clean would take, and a silent server is no refusal | group-two-checks-look-before-they-judge.md | upgrades/side-effects/two-checks-look-before-they-judge.eli16.md |

The members share no file. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** both let a check look at the facts before it answers, and they share no file, and they are independent. One test run serves them, and each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; no member reads what another one writes.
- **Which setting removes it?** For the identity check no setting is added or changed. For the command guard no setting is added.

## Side-effects questions

1. **Over-block:** A machine whose address is not on the allowed list stays unread, and so does one that has not installed this version yet. Folders such as build or out are not taken for build output, because people also keep source files there. A clean that would take them has to name them.
2. **Under-block:** A machine that is not read is named in the record, but no alarm is raised for it. While the local server is silent, a deployment goes on without its check. The agent is told so and has to look at the project and the destination itself.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** The new read is answered only for an active machine that is not revoked and has signed its request. It gives public fingerprints and epochs only. The guard refuses less in two places and gets no new authority. Its records hold no command text beyond what they held before; the two new identifiers name a call and a session, never a person. See docs/signal-vs-authority.md.
5. **Interactions:** none between the members; they share no file. The identity comparison only reads; it changes no key and no registry. A refusal of the server stays a refusal, also when it falls silent afterwards.
6. **External surfaces:** One new signed read between the machines of the same agent, with public fingerprints and epochs only; The text of a refusal, one notice, and two identifiers in the two records of the guard.
7. **Multi-machine posture:** Every active machine of the agent is asked. One with the previous version answers that it does not know the request, and it is listed as unread until it is updated. Each computer runs its own copy of the guard, asks its own server and writes its own record.
8. **Rollback cost:** revert the commit, or one member's files. After a revert the identity check asks with the older read again. Nothing has to be repaired. After a revert the guard is written anew at the next update. The records stay and may be deleted.

## Framework generality

The identity check runs in the server and is the same for every agent program. claude-code and codex-cli ask the same guard before a shell command; an agent program without such a hook is unchanged.

## Self-action

unbounded-self-action: no timer or job is added.

## Tests

- Without the change exactly the five planned cases of the 44 fail. With it all 18975 cases of the 130 named files pass, none skipped.
- Without the change exactly the eighteen planned cases of the 1249 fail. With it all 4590 cases of the 97 named files pass, none skipped.

## 6b. Operator-surface quality

No page for the identity check changes. No page for the command guard.

## 6c. Delight the user

What was wrong or incomplete is right.

No visible change: no rendered screen differs.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No timer or job is added. The identity check runs as often as before, and asking one computer ends after five seconds in all, a repeat included. Git is asked only for a clean, once and with a short time limit; without an answer the clean is refused.

## Seen before

- **Searched:** see each member's section, by its author.
- **Found:** see each member's section, and what a comparison with every landed paper gives:
  - Compare machine identity keys through signed peer reads: Earlier landed changes: none near. Words searched: announcement, unrevoked, unread, epochs, fingerprints, compare, monitor, peers.
  - The command guard asks what a clean would take, and a silent server is no refusal: 2026-12-30 #5729 "The command guard reads what a command does in its last three rules".
- **Differs:** The signed request between machines was there; now the identity check uses it. The guard asked Git already for a hard reset; now it also asks for a clean.

## Constitution check

Checked for each change by 30 December 2026 (one check for the identity comparison; one check for the command guard), every run completed; every point is answered in the member's record: One completed check for the identity comparison with four possible points, each answered in the record, One completed check for the command guard with one point, about a clean with a pattern; changed, with a case for each side.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

## Member: Compare machine identity keys through signed peer reads

- **Harm:** A machine could appear to agree with its peers even when no other machine had answered.
- **Smallest change:** Use the existing signed machine request. An active, unrevoked peer can read stored public fingerprints and epochs even when re-announcement is off. A check records each unread machine and the reason alongside any comparisons that succeeded.
- **Left out on purpose:** No change to re-announcement settings, the recovery GET, alarms or verdictUnknown. A machine whose address is not on the allowed list stays unread. A machine without this version that returns 404 is listed as unread. There is no retry over the old GET.

### Summary of the change

The monitor reads public identity projections over a signed machine channel and keeps unread peers visible.

### Decision-point inventory

A peer comparison is counted only after the nonce, responder and signature all validate.

### 1. Over-block

No operation is blocked beyond the existing address and registry checks.

### 2. Under-block

A machine that has not installed this version remains unread until it can answer the signed request.

### 3. Level-of-abstraction fit

Simplest sound route: Reuse the existing signed machine request and current identity registry.

### Framework generality

The signed machine request works for every active machine in the agent registry and does not depend on re-announcement being enabled.

### 4. Signal and authority

No new authority is added. The route exposes public comparison fields only to an active, unrevoked machine. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

The monitor records facts from signed responses and does not ask a model to decide whether keys match.

### 5. Interactions

Re-announcement settings remain unchanged. Existing verdictUnknown behavior remains unchanged when no peers can be read.

### 6. External surfaces

The machine identity monitor and its authenticated peer route exchange public fingerprints and epochs only. No key or bearer is exposed.

### 6b. Operator-surface quality

Who sees it: operators reviewing the existing machine identity status.
Visible behavior: the record uses the word ‘unread’ for a peer that could not be compared and keeps the reason beside the peers that answered.
First contact: after installation, an operator opens the existing identity comparison status and checks the source count and unread list.

### 6c. Delight the user

The existing status becomes more trustworthy because it distinguishes a real peer comparison from a self-only read.

No screen or visual layout changes.

Screenshots: no visible change — The server changes how it requests and records peer comparisons. The existing status view uses the same layout and controls.

### 7. Multi-machine posture

Only public fingerprints and epochs are exchanged. A refused, missing or revoked peer is recorded as unread. No key material or bearer is sent.

### 8. Rollback cost

Revert the commit. No migration or state repair.

### Conclusion

The check now distinguishes a successful peer comparison from a self-only or unread round. The comparison had read only itself in the recorded rounds reviewed. The original run covered 130 selected files, including the five edited test files.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. This is a read-only comparison with no new timer or retry loop.

### Evidence pointers

tests/unit/IdentityDivergenceMonitor.test.ts, tests/unit/IdentityProjectionEnvelope.test.ts, tests/integration/identity-reannounce-routes.test.ts, tests/e2e/multi-machine-http.test.ts, tests/e2e/a2a-inbox-lifecycle.test.ts. The comparison had read only itself in the recorded rounds reviewed. The original run covered 130 selected files, including the five edited test files.

### Seen before

- **Searched:** the identity projection route, its authentication, the divergence monitor and the signed machine request path.
- **Found:** the old comparison sent a recovery bearer and could read only the local machine.
- **Changed:** signed peer reads now return public fingerprints and epochs, while unread peers remain visible with their reason.

### Constitution check

The constitution check was completed on 30 December 2026 against 113 standards and four possible points. All points were answered.

- **Principal and authority:** the comparison uses the active machine registry and signed requests. It exposes public fingerprints and epochs only. It grants no new role, invitation or sharing permission.
- **Fail direction:** an address refusal, missing key, 404, invalid nonce, invalid responder or bad signature stays visible as an unread peer. The old recovery bearer is never retried after a signed refusal.
- **Cross-machine coherence:** re-announcement settings and `verdictUnknown` remain unchanged. Older machines are recorded as unread until they can answer the signed request.
- **No new activity:** the repair adds no retry loop, alarm, timer or person-facing notice. Dry-run behavior remains unchanged.

### Second-pass review

**Reviewer:** No Security Stalls

No Security Stalls read the package and checked code pass 4694b38c against fix 1342f73b and red 85777114. The reviewed change keeps signature refusals and older machines explicit. It never sends a bearer after a signed refusal, and a peer without this version remains unread. No pictures apply to this server-only change.

Tier 1. Runtime file: src/commands/server.ts, src/core/IdentityDivergenceMonitor.ts, src/server/identityProjectionRead.ts, src/server/machineRoutes.ts. Test file: tests/unit/IdentityDivergenceMonitor.test.ts, tests/unit/IdentityProjectionEnvelope.test.ts, tests/integration/identity-reannounce-routes.test.ts, tests/e2e/multi-machine-http.test.ts, tests/e2e/a2a-inbox-lifecycle.test.ts.

- **Harm removed.** A machine could appear to agree with its peers even when no other machine had answered.
- **Smallest change.** Use the existing signed machine request. An active, unrevoked peer can read stored public fingerprints and epochs even when re-announcement is off. A check records each unread machine and the reason alongside any comparisons that succeeded.
- **Left out on purpose.** No change to re-announcement settings, the recovery GET, alarms or verdictUnknown. A machine whose address is not on the allowed list stays unread. A machine without this version that returns 404 is listed as unread. There is no retry over the old GET.
- **Over-block and under-block.** A refused peer remains unread and does not produce a comparison. The change does not enable re-announcement or alter alarms.
- **Failure.** If a peer cannot be reached or its signature is invalid, the record names that peer and the reason. No bearer retry is attempted.
- **Does the server wait?** The comparison performs no new retry loop and does not send a person-facing notice.
- **Layer and authority.** No new authority is added. The route exposes public comparison fields only to an active, unrevoked machine. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Only public fingerprints and epochs are exchanged. A refused, missing or revoked peer is recorded as unread. No key material or bearer is sent.
- **External surfaces.** The machine identity monitor and its authenticated peer route exchange public fingerprints and epochs only. No key or bearer is exposed.
- **Rollback.** Revert the commit. No migration or state repair.
- LIVE: To be looked at after the installation: inspect the participating machines’ reports for a source count above one and compare the unread list to the expected peers.

### Seen before

- **Searched:** the identity projection route, its authentication, the divergence monitor and the signed machine request path.
- **Found:** the old comparison sent a recovery bearer and could read only the local machine.
- **Changed:** signed peer reads now return public fingerprints and epochs, while unread peers remain visible with their reason.

### Constitution check

The constitution check was completed on 30 December 2026 against 113 standards and four possible points. All points were answered.

- **Principal and authority:** the comparison uses the active machine registry and signed requests. It exposes public fingerprints and epochs only. It grants no new role, invitation or sharing permission.
- **Fail direction:** an address refusal, missing key, 404, invalid nonce, invalid responder or bad signature stays visible as an unread peer. The old recovery bearer is never retried after a signed refusal.
- **Cross-machine coherence:** re-announcement settings and `verdictUnknown` remain unchanged. Older machines are recorded as unread until they can answer the signed request.
- **No new activity:** the repair adds no retry loop, alarm, timer or person-facing notice. Dry-run behavior remains unchanged.

### Framework generality

The signed machine request works for every active machine in the agent registry and does not depend on re-announcement being enabled.

## Member: The command guard asks what a clean would take, and a silent server is no refusal

- **Harm:** work stands still without a danger. A session that wants to see what a clean would remove is refused, although a dry run removes nothing. And while the local server restarts, a deployment or a publication is refused, although nobody said anything against it.
- **Smallest change:** for a clean, the guard asks Git what would go. If every item is named in the command or is known build output, and the work copy is the session's own, the clean goes on. A dry run goes on everywhere. For a deployment, silence of the server is told apart from a refusal: it goes on with a notice and a record.
- **Left out on purpose:** a setting, a list of exceptions or a question to a person. A clean that also takes ignored files stays refused, and so does the removal of the present folder itself. The rule for database commands also counts selected method names under a second name. The other rules of the guard are unchanged.

### Summary of the change

only_named_goes() asks Git for the unsaved files in reach of the clean and accepts them only when named or known build output; own_copy() is shared with the reset rule. cleans_only_look() accepts a dry run. In the deployment check a refused connection on both attempts is "offline", an answer that did not come within the budget is "timeout", a dropped connection stays a failed check. If the server refused a key, silence afterwards does not lift that. The record writer takes tool_use_id and session_id from the event as "tool" and "talk", only letters, digits, _ and -, at most 100 characters; otherwise the row is as before. script_hands_words() and DB_CALL count selected method names, such as execute, also where the method is named without being called. This is a choice of names, not proof of a database: other things can have a method of that name.

### Decision-point inventory

The rules keep their authority to refuse. The clean rule reports how many files or folders would be lost without revealing their names. The deployment check still stops on a refusal of the server; it no longer turns silence into one. The notice gives no new right. The rule for database commands refuses a little more than before; all other rules still run as they did.

### 1. Over-block

With a pattern, every unsaved file in the copy counts as in its reach: the clean goes on only when all of them are build output. With a variable it stays refused, because its value could also be an option that takes ignored files. Refused too is a clean after a program that may have written files in the same command.

### 2. Under-block

A second name for a method such as run, exec or query is not followed when nothing in the text names a database, because many ordinary things have methods of that name. A name in the command is taken as meant, also when that file was never saved. When the server is away, a wrong project is noticed only by the agent itself. A program that hides its act is not seen, as before. The notice is only a reminder: it does not show that the agent or a person checked the destination before the deployment ran. The hook for permission questions now says yes in that case, as it does for the two other notices of this check, and its answer does not repeat the notice.

### 3. Level-of-abstraction fit

Simplest sound route: the guard itself: only there the whole command stands before it runs.

### Framework generality

claude-code and codex-cli run the same guard before a shell command. gemini-cli and the others that take the installed guard get the same text; an engine without such a hook is unchanged.

### 4. Signal and authority

The guard refuses less in two places; no new authority. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

It stands on the two changes before it on the same guard and uses their finding of the own work copy and their record. The rule for a hard reset is unchanged.

### 6. External surfaces

The refusal carries one more line that says what was found. A deployment that went on without the check shows the agent a notice. The file .instar/logs/dangerous-command-passes.jsonl on the machine is readable by its owner only. Its lines and those of dangerous-command-refusals.jsonl carry the two identifiers.

### 7. Multi-machine posture

Each machine runs its own copy, asks its own server and writes its own record. Which work copy belongs to a session is noted on that machine only. For a team: the record names a session, never a person, and holds no command. The two new identifiers point to a transcript that lies on the same machine only.

### 8. Rollback cost

Revert the commit; the guard is written anew at the next update. The record stays and may be deleted.

### Conclusion

A clean is refused if it would remove an unsaved item that is neither explicitly named as a file or folder nor recognized as build output, and a deployment when somebody or something speaks against it. Without the change exactly 18 cases of the changed tests fail: eleven for a clean, two for the record, two for the deployment check, one for its new notice and two for a database call under a second name. A clean is refused if it would remove an unsaved item that is neither explicitly named as a file or folder nor recognized as build output.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. One line for each yes that an older rule would have refused, one file with a size limit. Nobody is asked and nothing is repeated.

### Evidence pointers

a new file, tests/unit/dangerous-command-guard-clean.test.ts, that works on real small work copies made for the test, and new cases in tests/e2e/deployment-coherence.test.ts with a server made for the test, and a new case in tests/unit/dangerous-command-guard-fail-closed.test.ts for the two record fields, and new cases in tests/unit/dangerous-command-guard-own-work.test.ts for a database call under a second name. Without the change exactly 18 cases of the changed tests fail: eleven for a clean, two for the record, two for the deployment check, one for its new notice and two for a database call under a second name. A clean is refused if it would remove an unsaved item that is neither explicitly named as a file or folder nor recognized as build output.

### Seen before

- **Searched:** the guard in its three installed forms, the deployment check, its document and its tests.
- **Found:** the guard already knows whether a work copy is the session's own; the deployment check already tries a second time when nobody listens.
- **Differs:** the clean was refused by its words alone, and one word, "unavailable", stood for a silent server as well as for a broken setup.

### Constitution check

The check was completed on this record on 29 December 2026, against 113 standards. The run named one point.

- **A clean with a pattern was refused without looking.** Right, and it is changed. The guard now asks Git about every unsaved file in the work copy. When all of them are build output, a pattern can hit nothing else, and the clean goes on. When a new file is among them, it is refused, and the refusal says how many there are and how to go on. Both sides have a case. Only a variable stays refused without that question: its value could be an option that also takes ignored files, and those can hold settings and notes that exist nowhere else.

**Simplest route.** The question to Git that the guard asks for a hard reset anyway, asked once more for a clean. No list of allowed commands and no second program.

### Second-pass review

**Reviewer:** echo-identity-and-security-levels, not the author
**Verdict:** PASS on the code, given after repairs and carried to the final head

- The first reading found two gaps, and both are closed. An answer of the server that began and broke off was taken for silence; it is a failed check now and refuses. And only the first clean of a command was looked at; now everything up to the last one is, and a clean in a loop is refused.
- The reviewer asked for a case in which a saved file is changed between two acts of one command. It stands in the change before this one, on the same guard.
- When this change was moved onto the signed form of that change, the reviewer compared both and let the PASS stand: the rule for a clean and the deployment check are unchanged.
- When that change was on main, this one was moved onto the release that holds it. The reviewer compared again: all nine files are the ones read before.
- Then a small repair was added for a database call under a second name. The reviewer read that difference, passed it, and asked that the paper speak of selected method names, because other things can have such names too.
- The full run then showed that a test lists every notice of the guard; the new one was added there. The reviewer tried the hook for permission questions with it: it says yes to the notice and no to a refusal or a request for a check first.
- Reading the finished papers, the reviewer found that they promised protection for every unsaved file. They now say which ones a clean can delete: those that the command names or that are build output.
- The reviewer read the source and the tests, tried only that hook by itself, and did not run the full tests. The runs stand below as evidence of their own.

Tier 1. Runtime file: src/core/dangerousCommandAnchor.ts, src/core/deploymentCoherenceGuard.ts, the template of the guard, and docs/specs/deployment-coherence.md with its plain text. Test file: a new file, tests/unit/dangerous-command-guard-clean.test.ts, that works on real small work copies made for the test, and new cases in tests/e2e/deployment-coherence.test.ts with a server made for the test, and a new case in tests/unit/dangerous-command-guard-fail-closed.test.ts for the two record fields, and new cases in tests/unit/dangerous-command-guard-own-work.test.ts for a database call under a second name.

- **Harm removed.** Work stands still without a danger. A session that wants to see what a clean would remove is refused, although a dry run removes nothing. And while the local server restarts, a deployment or a publication is refused, although nobody said anything against it.
- **Smallest change.** For a clean, the guard asks Git what would go. If every item is named in the command or is known build output, and the work copy is the session's own, the clean goes on. A dry run goes on everywhere. For a deployment, silence of the server is told apart from a refusal: it goes on with a notice and a record.
- **Left out on purpose.** A setting, a list of exceptions or a question to a person. A clean that also takes ignored files stays refused, and so does the removal of the present folder itself. The rule for database commands also counts selected method names under a second name. The other rules of the guard are unchanged.
- **Over-block and under-block.** Less than before. Folders such as "build" or "out" are not taken for leftovers, because people also keep source files there; the agent names them.
- **Failure.** If Git gives no clear answer about the work copy, the clean is refused. If the deployment check fails for any reason other than silence, the refusal stays as before. If the record cannot be written, the answer is the same.
- **Does the server wait?** Hardly. Git is asked only for a clean, with a short time limit; no answer means no. The time for the deployment check is unchanged.
- **Layer and authority.** The guard refuses less in two places; no new authority. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each machine runs its own copy, asks its own server and writes its own record. Which work copy belongs to a session is noted on that machine only. For a team: the record names a session, never a person, and holds no command. The two new identifiers point to a transcript that lies on the same machine only.
- **External surfaces.** The refusal carries one more line that says what was found. A deployment that went on without the check shows the agent a notice. The file .instar/logs/dangerous-command-passes.jsonl on the machine is readable by its owner only. Its lines and those of dangerous-command-refusals.jsonl carry the two identifiers.
- **Rollback.** Revert the commit; the guard is written anew at the next update. The record stays and may be deleted.
- LIVE: on with the installation; no setting is needed.

### Seen before

- **Searched:** the guard in its three installed forms, the deployment check, its document and its tests.
- **Found:** the guard already knows whether a work copy is the session's own; the deployment check already tries a second time when nobody listens.
- **Differs:** the clean was refused by its words alone, and one word, "unavailable", stood for a silent server as well as for a broken setup.

### Constitution check

The check was completed on this record on 29 December 2026, against 113 standards. The run named one point.

- **A clean with a pattern was refused without looking.** Right, and it is changed. The guard now asks Git about every unsaved file in the work copy. When all of them are build output, a pattern can hit nothing else, and the clean goes on. When a new file is among them, it is refused, and the refusal says how many there are and how to go on. Both sides have a case. Only a variable stays refused without that question: its value could be an option that also takes ignored files, and those can hold settings and notes that exist nowhere else.

**Simplest route.** The question to Git that the guard asks for a hard reset anyway, asked once more for a clean. No list of allowed commands and no second program.

### Framework generality

claude-code and codex-cli run the same guard before a shell command. gemini-cli and the others that take the installed guard get the same text; an engine without such a hook is unchanged.
