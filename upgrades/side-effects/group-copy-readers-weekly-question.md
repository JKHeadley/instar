# Side-Effects Review — Group: no copy goes where everybody can read it, and one update question a week

**Version / slug:** `group-copy-readers-weekly-question`

**Change class:** correction — corrects: observed: in a trial on 28 December 2026 with an invented copy the push by command line sent the folder of an agent to a new address without finding out who can read it, and the offer of the online copy did not name the conversations that go with it; and with automatic updates off the owner was asked again after every restart and every new version, although versions were being installed all the time — surface: the online copy of the folder of an agent, and the question about installing an update

1. **Harm, one per member:** (1) An owner can have the folder of the agent copied to an address on the internet. If everybody can read that address, the memory and the conversations are open to all, and nobody said so. This was found by trying it; no real case is known. (2) With automatic updates off, the agent asked again after every restart and for every new version, although new versions were being installed all the time. A machine that does not lead could ask too.
2. **Smallest change:** (1) One question to the Git server before each push, asked as a stranger would ask it, and one sentence in the offer. If everybody can read the address, nothing is sent. LIVE: on with the installation. (2) The updater remembers when it asked and when the running version changed, and asks only after seven quiet days, and only on the machine that leads. LIVE: on with the installation.
3. **Left out:** (1) What is in the copy, its history, the way the agent offers by itself with its own check, and the hourly sync of a project folder stay as they are. (2) The words of the question, automatic updates themselves and all other messages about updates stay as they are.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| The online copy of the folder is not sent where everybody can read it | group-copy-readers-weekly-question.md | upgrades/side-effects/copy-readers-weekly-question.eli16.md |
| The question about installing an update comes at most once a week | group-copy-readers-weekly-question.md | upgrades/side-effects/copy-readers-weekly-question.eli16.md |

The members share no file. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** both change what the agent asks or says before it does something for the owner: one looks who can read an address, the other does not ask again what was just asked, and they are independent. One test run serves them, and each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; no member reads what another one writes.
- **Which setting removes it?** For the question before a push a revert does. For the weekly question a revert does.

## Side-effects questions

1. **Over-block:** A server of the owner that hands the copy to everybody in the house without a sign-in is refused too, and so is a web address that answers with a redirect. The message says what to do. After an update nobody is asked for a week, even if a newer version is there.
2. **Under-block:** Where nobody can tell who reads an address, the copy goes on as before, and the answer says so. Two machines do not tell each other when they asked; after a change of the leading machine the question can come once more.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** One new refusal, only on the way out; nothing is allowed that was refused before. None is touched; the owner still decides about each installation. See docs/signal-vs-authority.md.
5. **Interactions:** none between the members; they share no file. No answer counts as not known, never as private. The state on the computer is saved in every case. The time of the question is written to the state the updater already keeps, so a restart does not forget it.
6. **External surfaces:** `instar git push` and `POST /git/push` can refuse with new reasons, and the answer can carry one more sentence in the field `notice`; the offer names conversations and chat attachments; The question about installing comes less often; its words do not change.
7. **Multi-machine posture:** Each computer asks before its own push; one with an older version sends without asking until it is updated. Only the machine that leads asks; the others stay quiet.
8. **Rollback cost:** revert the commit, or one member's files. The next push goes without the question again; nothing is stored. The old question comes back; the additional values in the state file are ignored.

## Framework generality

The program asks the question itself, for every engine alike. The updater is the same for every engine.

## Self-action

unbounded-self-action: no timer or job is added.

## Tests

- The question before a push, joined with main: on 28 December 2026, without the repair but with the new tests, exactly the eight planned cases of 85 fail. With it, on 29 December 2026, all 2847 cases of the 197 named files pass on a Mac, none skipped.
- The weekly question, joined with main, on 29 December 2026: without the repair but with the new tests exactly the four planned cases of 43 fail. With it all 2793 cases of the 124 named files pass, none skipped.

## 6b. Operator-surface quality

The text of one offer names more things; no page is new. No page changes for this part.

## 6c. Delight the user

What was wrong or incomplete is right.

No visible change: no rendered screen differs.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop, timer or retry. No loop: one question for each push, which waits up to twenty seconds for the answer; nothing else waits for it. The existing look for a new version; the question is bounded to one in seven days, also after a restart.

## Seen before

- **Searched:** see each member's section, by its author (2026-12-26 or 2026-12-27).
- **Found:** see each member's section.
- **Differs:** The way the agent offers by itself had such a check with its own key; the older command had none. The agent forgot at each restart that it had already asked.

## Constitution check

Checked for each change between 26 and 28 December 2026 (one run for the question before a push; one run for the weekly question), every run completed; every point is answered in the member's record: One completed run for the question before a push on 28 December 2026 with seven possible points; all are answered in its record, One completed run for the weekly question on 29 December 2026 with five points; all are answered in its text.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

## Member: The online copy is not sent where everybody can read it

- **Harm:** An owner has the folder of their agent copied to an address on the internet by the command for it. If that repository is public, everybody can read the agent’s memory and its conversations, and nobody says so. The way the agent offers by itself refuses a public repository already; the older command did not ask. And who said yes to the offer read of memory, settings and identity files, not of conversations. This was found by trying it; no real case is known.
- **Smallest change:** one question before each push, in the one function that all three ways of this kind share, and one sentence in the offer. The question goes to the Git server itself, as a stranger would ask it. It needs no key and no setting, and the answer is about exactly what matters.
- **Left out on purpose:** what is in the copy, its history, every saved state on the computer, the way the agent offers by itself with its own check, the confirmation of a first push, and the hourly sync of a project folder.

### Summary of the change

gitAddressReaders.ts: asks the Git server without a sign-in and without the settings of this computer; an SSH address counts only where it names exactly one of four big services, whose web address leads to the same repository; GitStateManager.ts: push() asks who can read the address, refuses one that is open to everybody or answers with a redirect, says in its answer when nobody can tell, lets Git itself confirm that it is the only one it sends to, puts the address before back when it is not (not after every other error of Git), and sends exactly the commit whose history it checked, without following a redirect; git.ts and routes.ts: wait for the answer and hand the sentence on; catalog.ts and recipes.ts: the words of the offer.

### Decision-point inventory

One, by fixed rules: open to everybody, asks for a sign-in, a redirect, or not known.

### 1. Over-block

A repository whose address answers with a redirect, for example after it was renamed at its service, stops until the right address is named. The saved state on the computer and what is already online stay.

### 2. Under-block

Where nobody can tell who reads the address, the copy still goes there, with a sentence that says so. That is on purpose: a copy that worked must not stop with an update before its owner has a way to say that the place is theirs. That way, and the stop for unverified addresses, are ordered together as S2223. An address that asks for a sign-in counts as closed; that shows no more than that a stranger is asked to sign in. If the SSH settings of a computer send the full name of one of the four big services to another machine, that is not noticed.

### 3. Level-of-abstraction fit

Simplest sound route: the function that sends, so that no caller can forget the question.

### Framework generality

No framework difference. The question is asked by the program for claude-code, codex-cli, gemini-cli and every other framework.

### 4. Signal and authority

A new refusal, only on the way out. Nothing is allowed that was refused before. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No model takes part.

### 5. Interactions

The check for files that must stay on the computer runs before it, on exactly the commit that is sent. A yes to an offer is bound to its words, so an offer that is open during the update is shown once more; a yes given before stays. What such an owner sees in the list of their services changes its words with the update, so they can read what goes along and switch it off.

### 6. External surfaces

The command "instar git push" and the address POST /git/push can refuse with new reasons, and their answer can carry one more sentence, in the field notice. The text of the offer names conversations and chat attachments, and who can read them.

### 7. Multi-machine posture

Each machine asks before its own push. A machine with an older version still sends without asking until it is updated.

### 8. Rollback cost

Revert the commit. Nothing is stored.

### Conclusion

The copy of an agent’s folder no longer goes to an address that hands it to a stranger. An address that gives no clear answer could still be public; there the answer says so. And the offer says what is in the copy. Nothing is counted. A refused push says its reason to the one who asked for it; so nobody waits for a copy that never went. The automatic push after a save would write one line into the log, but nothing in the program starts it today.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. Each push is answered at once. Nothing stays open.

### Evidence pointers

tests/unit/git-address-readers.test.ts, tests/unit/git-state-own-rules.test.ts, tests/unit/git-state-manager.test.ts, tests/e2e/recommended-services-alive.test.ts. Nothing is counted. A refused push says its reason to the one who asked for it; so nobody waits for a copy that never went. The automatic push after a save would write one line into the log, but nothing in the program starts it today.

### Seen before

- **Searched:** every place in the program that sends an agent’s folder, every caller of the push, and every text that says what the online copy holds.
- **Found:** the command, the address of the server and the automatic push after a save share one function. The automatic one is not started by anything today. The offered way has its own check with its own key and stays as it is.
- **Also found:** the check of the offered way cannot be used here. Without a key the service answers the same for a private repository and for one that does not exist. The Git server tells a stranger clearly: it hands the repository out, or it asks for a sign-in.
- **Honest limit:** a restored copy brings back what was sent, no more. The hourly sync of a whole project folder is another way and is not touched. It also serves projects that are public on purpose.

### Constitution check

One completed run on the final record on 28 December 2026 at 16:29 Pacific, 113 standards, seven possible points; two more below come from the runs before. One of these found that the review still described an earlier form of the change, in which an unknown address got nothing; that text is corrected.

- **The copy goes on where nobody can tell who reads it (Least revelation):** on purpose, and the record says so. It is what happens today, only that today nobody says it. Stopping it with an update would take the only second copy away from owners who did nothing wrong, before they have a way to say that the place is theirs. That way and the stop belong together; they are ordered as S2223, with a date.
- **A sign-in challenge does not say who can read, and SSH settings can send a known name elsewhere (Verify the State, Not Its Symbol):** both right, and the record names both as limits. The offer says it to the owner before they choose: anyone with read access can read it. The change answers one question with certainty: can everybody read this address without a sign-in.
- **Four services by name (Judgment Within Floors):** the four are not the only allowed addresses. The names answer one narrow question: where an SSH address and a web address are the same repository. For any other SSH server a web answer would prove nothing, so the answer says that it could not be verified.
- **An earlier yes stays, although the offer named fewer things (Intelligence Infers, Keywords Only Guard):** switching such copies off would take away the only second copy these owners have, and the agent's own reminder told them that it protects their conversations. The list of their services shows the fuller words after the update, with the way to switch it off.
- **The first conclusion said more than the change can do (no claim of done without evidence):** right and corrected. An address without a clear answer could be public, and the texts now say that.
- **Nothing is counted (Observability):** every refusal and every "could not be verified" goes at once to the one who asked for the push. Each reason is a sentence of its own.
- **Conversations of team members are in the copy too (Always Serves a Team):** right, and not new. The copy is the owner's backup of their own agent, and only the owner can set it up. This change only takes readers away: it stops the copy where everybody could read what team members wrote.
- **A renamed private repository is stopped at its old address (Structure Decides Alone Only on an Exact Match):** on purpose. The question was asked at one address and the copy would arrive at another, for which nobody has an answer. A copy that has gone out cannot be taken back; a copy that waits can be sent later. Nothing is lost: the state on the computer is saved, the message says that the address was not confirmed, and naming the new address once is enough. This holds for a web address; for an SSH address a redirect of its web page says nothing about where the copy goes, so there the answer is that it could not be verified.

### Second-pass review

**Reviewer:** Identity and Security, a session that did not write the change, read the full difference on 28 December 2026, and each later difference again.

**Verdict:** PASS

1. An address that hands the copy to a stranger gets nothing, on every way to push, and no confirmation changes it. Where nobody can tell, the copy goes on as it did before the change, under the confirmation it already had, and the answer says that it could not be verified; such an address could still be public. The stop for those is ordered as S2223.
2. The first reading found that the named address was asked, while Git could be set to send to another one. Now Git itself has to say that the named address is its only destination, directly before the push, and a case changes the setting while the question is still running.
3. The offer now says who can read the copy, and the promise about secrets in free text is gone.
4. Limits that stay, and stand in the record: a request for a sign-in shows only that strangers are asked to sign in; and SSH settings that send the full name of a big service to another machine are not noticed.

Tier 1. Runtime file: src/core/gitAddressReaders.ts, src/core/GitStateManager.ts, src/commands/git.ts, src/server/routes.ts, src/recommended/catalog.ts, src/recommended/recipes.ts. Test file: tests/unit/git-address-readers.test.ts, tests/unit/git-state-own-rules.test.ts, tests/unit/git-state-manager.test.ts, tests/e2e/recommended-services-alive.test.ts.

- **Harm removed.** An owner has the folder of their agent copied to an address on the internet by the command for it. If that repository is public, everybody can read the agent’s memory and its conversations, and nobody says so. The way the agent offers by itself refuses a public repository already; the older command did not ask. And who said yes to the offer read of memory, settings and identity files, not of conversations. This was found by trying it; no real case is known.
- **Smallest change.** One question before each push, in the one function that all three ways of this kind share, and one sentence in the offer. The question goes to the Git server itself, as a stranger would ask it. It needs no key and no setting, and the answer is about exactly what matters.
- **Left out on purpose.** What is in the copy, its history, every saved state on the computer, the way the agent offers by itself with its own check, the confirmation of a first push, and the hourly sync of a project folder.
- **Over-block and under-block.** A server of the owner’s own that hands the copy to everybody in the house without a sign-in is refused. From the outside it looks the same as one open to the whole world. The message says to make it private. A web address that answers with a redirect is refused too, with the request to check the address; before, Git followed it by itself.
- **Failure.** No answer counts as "not known", never as "private", and the answer to the push says so.
- **Does the server wait?** A push waits up to twenty seconds for the answer. Nothing else waits for it.
- **Layer and authority.** A new refusal, only on the way out. Nothing is allowed that was refused before. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each machine asks before its own push. A machine with an older version still sends without asking until it is updated.
- **External surfaces.** The command "instar git push" and the address POST /git/push can refuse with new reasons, and their answer can carry one more sentence, in the field notice. The text of the offer names conversations and chat attachments, and who can read them.
- **Rollback.** Revert the commit. Nothing is stored.
- LIVE: on with the installation

### Seen before

- **Searched:** every place in the program that sends an agent’s folder, every caller of the push, and every text that says what the online copy holds.
- **Found:** the command, the address of the server and the automatic push after a save share one function. The automatic one is not started by anything today. The offered way has its own check with its own key and stays as it is.
- **Also found:** the check of the offered way cannot be used here. Without a key the service answers the same for a private repository and for one that does not exist. The Git server tells a stranger clearly: it hands the repository out, or it asks for a sign-in.
- **Honest limit:** a restored copy brings back what was sent, no more. The hourly sync of a whole project folder is another way and is not touched. It also serves projects that are public on purpose.

### Constitution check

One completed run on the final record on 28 December 2026 at 16:29 Pacific, 113 standards, seven possible points; two more below come from the runs before. One of these found that the review still described an earlier form of the change, in which an unknown address got nothing; that text is corrected.

- **The copy goes on where nobody can tell who reads it (Least revelation):** on purpose, and the record says so. It is what happens today, only that today nobody says it. Stopping it with an update would take the only second copy away from owners who did nothing wrong, before they have a way to say that the place is theirs. That way and the stop belong together; they are ordered as S2223, with a date.
- **A sign-in challenge does not say who can read, and SSH settings can send a known name elsewhere (Verify the State, Not Its Symbol):** both right, and the record names both as limits. The offer says it to the owner before they choose: anyone with read access can read it. The change answers one question with certainty: can everybody read this address without a sign-in.
- **Four services by name (Judgment Within Floors):** the four are not the only allowed addresses. The names answer one narrow question: where an SSH address and a web address are the same repository. For any other SSH server a web answer would prove nothing, so the answer says that it could not be verified.
- **An earlier yes stays, although the offer named fewer things (Intelligence Infers, Keywords Only Guard):** switching such copies off would take away the only second copy these owners have, and the agent's own reminder told them that it protects their conversations. The list of their services shows the fuller words after the update, with the way to switch it off.
- **The first conclusion said more than the change can do (no claim of done without evidence):** right and corrected. An address without a clear answer could be public, and the texts now say that.
- **Nothing is counted (Observability):** every refusal and every "could not be verified" goes at once to the one who asked for the push. Each reason is a sentence of its own.
- **Conversations of team members are in the copy too (Always Serves a Team):** right, and not new. The copy is the owner's backup of their own agent, and only the owner can set it up. This change only takes readers away: it stops the copy where everybody could read what team members wrote.
- **A renamed private repository is stopped at its old address (Structure Decides Alone Only on an Exact Match):** on purpose. The question was asked at one address and the copy would arrive at another, for which nobody has an answer. A copy that has gone out cannot be taken back; a copy that waits can be sent later. Nothing is lost: the state on the computer is saved, the message says that the address was not confirmed, and naming the new address once is enough. This holds for a web address; for an SSH address a redirect of its web page says nothing about where the copy goes, so there the answer is that it could not be verified.

### Framework generality

No framework difference. The question is asked by the program for claude-code, codex-cli, gemini-cli and every other framework.

## Member: The question about installing an update comes at most once a week

- **Harm:** with automatic updates off, the agent asked “Would you like me to install …?” 61 times between 5 and 28 December 2026 on one installation, although new versions were installed there all the time. That it had already asked was forgotten at every restart, and again whenever the newest version was running. Nothing kept a machine that does not lead from asking too.
- **Smallest change:** three values in the state file the updater already has, one condition before the question, and one line that tells the updater whether its machine leads. No new setting, address, store or service.
- **Left out on purpose:** the words of the question, automatic updates themselves, all other messages about updates, and a sign for who installs. Two machines do not tell each other when they asked.

### Summary of the change

AutoUpdater keeps runningVersion, runningVersionChangedAt and installQuestionAskedAt in state/auto-updater.json. At every check it compares the version of the running process with the stored one. The question goes out only if both times are more than seven days old and holdsLease() says that this machine leads. The marker coalescingUntil = notified is no longer written.

### Decision-point inventory

Whether the question about installing goes out. Decision point: invariant (two times and who leads, no judgment). The seven days come from the rule “at most once a week” for this one question; they hold back a question, never an installation, and the version stays visible meanwhile.

### 1. Over-block

An owner who switches automatic updates off waits up to seven days for the first question. If the message cannot be delivered, that week has no question; the failure is in the log and the version in the status.

### 2. Under-block

After the lead has moved to another machine a second question within a week is possible. An owner who never answers is asked every week.

### 3. Level-of-abstraction fit

Simplest sound route: the program that asks, because it alone knows which version runs and when it asked.

### Framework generality

An owner can switch automatic updates off. The agent then asks whether it should install a new version. The question does not depend on which program runs a session.

### 4. Signal and authority

None is added and none is taken away. Whether something is installed is still decided by the owner or by whoever installs by hand. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

localVerifyWiring.ts still tolerates the old marker; it had no effect there and has none now. The cancelling of a queued installation when automatic updates are switched off is unchanged.

### 6. External surfaces

The question about installing an update in the topic for updates, only with automatic updates off.

### 7. Multi-machine posture

Each machine keeps its own two times. Only the leading machine asks. If the lead moves to another machine that has run the same version for more than seven days, that one does not know when the first one asked, and a second question within the same week is possible.

### 8. Rollback cost

Reverting the commit brings back the old question. The three additional values in the state file are ignored by the older version.

### Conclusion

A question is worth asking when nobody is taking care of the matter. Two stored times tell that apart. To be looked at seven days after the installation: the messages in the topic for updates since then. Where versions were installed in that week, the question must not appear at all. Needs You makes this look.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. The question comes back by itself when nothing has been installed for a week, so a forgotten installation is noticed.

### Evidence pointers

tests/unit/AutoUpdater-autoapply-cancel.test.ts, tests/unit/graceful-updates-phase2.test.ts. To be looked at seven days after the installation: the messages in the topic for updates since then. Where versions were installed in that week, the question must not appear at all. Needs You makes this look.

### Seen before

- **Where versions are installed often**, the question does not come, whoever installs them.
- **Where nothing has been installed for more than seven days**, it comes once, names the newest version, and comes again after seven days at the earliest. A restart changes nothing about that.
- **Only the machine that leads asks.** An agent with one machine always leads.
- **Right after switching automatic updates off** the question no longer comes at once, but only when the running version is more than seven days old. Until then the new version stands in the update status.
- **What the owner has to do:** nothing.

### Constitution check

The check was completed in one run on this record on 29 December 2026, against 113 standards. The run named five points; all are answered here.

- **The seven days are a fixed number.** They are the rule itself, “at most once a week”, decided for this one question. They hold back a question and never an installation. The new version stands in the update status the whole time, and the owner can ask for it on any day.
- **Two machines do not share when they asked.** That is a named limit. A second question within a week needs a change of the lead to a machine that has itself run the same version for more than seven days. Before this change every machine could ask at every restart.
- **The time is saved before the message is sent.** The value says when the question was last tried, not that the owner has read it, and nothing else reads it. The other order would ask again at every start if saving fails, which is the fault being corrected. A failed delivery is written to the log.
- **The question repeats without an end if nobody answers.** At most once a week, and only while nothing is installed. Any installation ends it. The version before had no limit at all.
- **An unanswered question comes again.** An owner who switched automatic updates off has kept this decision for themselves, so the agent may not install by itself. One reminder a week, only when nothing has been installed for a week, keeps a forgotten installation from going unnoticed.

### Second-pass review

**Reviewer:** echo-safe-build-updates, not the author
**Verdict:** CODE PASS on 29 December 2026, by reading; read on 190920250ab9f66adbe56642c912821d0e8b10ca

- One case for both ways of installing is enough: the version of the running process is compared, and it does not know the way. An installation that has not been restarted yet does not count as a change, which is right.
- The line in the server start is right: a machine without an identity counts as leading, so an agent with one machine still asks. If nobody leads for a moment, nothing is written as asked. No test runs this line.
- Saving before sending is right: the other way round, a failed save would ask again at every start, which is the fault itself.
- Each machine has its own state file. The limit that follows is named in the paper; carrying the time between machines would be more code than the harm is worth.

Tier 1. Runtime file: src/commands/server.ts, src/core/AutoUpdater.ts. Test file: tests/unit/AutoUpdater-autoapply-cancel.test.ts, tests/unit/graceful-updates-phase2.test.ts.

- **Harm removed.** With automatic updates off, the agent asked “Would you like me to install …?” 61 times between 5 and 28 December 2026 on one installation, although new versions were installed there all the time. That it had already asked was forgotten at every restart, and again whenever the newest version was running. Nothing kept a machine that does not lead from asking too.
- **Smallest change.** Three values in the state file the updater already has, one condition before the question, and one line that tells the updater whether its machine leads. No new setting, address, store or service.
- **Left out on purpose.** The words of the question, automatic updates themselves, all other messages about updates, and a sign for who installs. Two machines do not tell each other when they asked.
- **Over-block and under-block.** Over-block and under-block: when the question still comes.
- **Failure.** If a stored time is missing or unreadable, a missing “last changed” counts as now and a missing “last asked” counts as long ago. If the state cannot be saved, the updater goes on, as before.
- **Does the server wait?** Nobody waits longer. The change compares two stored times at a check that already runs; it adds no reading over the network and no model call.
- **Layer and authority.** None is added and none is taken away. Whether something is installed is still decided by the owner or by whoever installs by hand. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each machine keeps its own two times. Only the leading machine asks. If the lead moves to another machine that has run the same version for more than seven days, that one does not know when the first one asked, and a second question within the same week is possible.
- **External surfaces.** The question about installing an update in the topic for updates, only with automatic updates off.
- **Rollback.** Reverting the commit brings back the old question. The three additional values in the state file are ignored by the older version.
- LIVE: on with the installation

### Seen before

- **Where versions are installed often**, the question does not come, whoever installs them.
- **Where nothing has been installed for more than seven days**, it comes once, names the newest version, and comes again after seven days at the earliest. A restart changes nothing about that.
- **Only the machine that leads asks.** An agent with one machine always leads.
- **Right after switching automatic updates off** the question no longer comes at once, but only when the running version is more than seven days old. Until then the new version stands in the update status.
- **What the owner has to do:** nothing.

### Constitution check

The check was completed in one run on this record on 29 December 2026, against 113 standards. The run named five points; all are answered here.

- **The seven days are a fixed number.** They are the rule itself, “at most once a week”, decided for this one question. They hold back a question and never an installation. The new version stands in the update status the whole time, and the owner can ask for it on any day.
- **Two machines do not share when they asked.** That is a named limit. A second question within a week needs a change of the lead to a machine that has itself run the same version for more than seven days. Before this change every machine could ask at every restart.
- **The time is saved before the message is sent.** The value says when the question was last tried, not that the owner has read it, and nothing else reads it. The other order would ask again at every start if saving fails, which is the fault being corrected. A failed delivery is written to the log.
- **The question repeats without an end if nobody answers.** At most once a week, and only while nothing is installed. Any installation ends it. The version before had no limit at all.
- **An unanswered question comes again.** An owner who switched automatic updates off has kept this decision for themselves, so the agent may not install by itself. One reminder a week, only when nothing has been installed for a week, keeps a forgotten installation from going unnoticed.

### Framework generality

An owner can switch automatic updates off. The agent then asks whether it should install a new version. The question does not depend on which program runs a session.
