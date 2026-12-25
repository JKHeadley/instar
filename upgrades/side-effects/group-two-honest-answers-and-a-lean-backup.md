# Side-Effects Review — Group: two honest answers in Telegram and Slack, and a leaner hourly backup

**Version / slug:** `group-two-honest-answers-and-a-lean-backup`

**Change class:** correction — corrects: observed: a report (62a6ab9b) of 21 December 2026 of a file over 20 MB that can never be fetched, while the owner was told that it had arrived; a report (1a7203de) of 21 December 2026 of two replies into Slack that ended as uncertain after 35 seconds although the message appeared later; the hourly backup into git took in the whole kept copy of the installed version, and the next start had to work it off file by file — surface: the answer to a file sent in Telegram and the script that sends a reply into Slack and the kept copy of the installed version

1. **Harm, one per member:** (1) Telegram does not let a bot fetch a file of more than 20 MB. When an owner sent such a file, the agent answered "Received by Instar.", or it asked for the same file again. The first is not true, and the second can never work. (2) The script that sends a reply into Slack hung up after 35 seconds. The server may work on a reply for up to 120 seconds, because it is read once more before it goes out. The agent then did not know whether the message had arrived. (3) Every machine keeps one checked copy of the version it runs. On agents that ignore only the installation folder itself, the hourly backup into git takes in this copy as well, tens of thousands of files. When the copy is replaced later, the start of the server has to work off every one of these files, and starts take many minutes.
2. **Smallest change:** (1) When the fetching has failed and Telegram itself named a size over 20 MB, one sentence says so and asks for a smaller file or a link. (2) The script waits 125 seconds, the same as the one for Telegram. (3) The copy carries its own small rule file that tells git to leave this folder alone; copies that already exist get it at the next check, without being built again.
3. **Left out:** (1) a check before the fetching, any help with large files, and the caption when the server asks Telegram by itself: there it is lost together with the file, as today. (2) the time limits of the server, what counts as uncertain, and the number of attempts. (3) the settings of the owner for git, the copy itself, how it is checked and restored, and files git already keeps.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| The sentence comes only after the fetching has failed | group-two-honest-answers-and-a-lean-backup.md | upgrades/side-effects/two-honest-answers-and-a-lean-backup.eli16.md |
| Scripts that were changed by hand stay as they are | group-two-honest-answers-and-a-lean-backup.md | upgrades/side-effects/two-honest-answers-and-a-lean-backup.eli16.md |
| Files git already keeps stay there | group-two-honest-answers-and-a-lean-backup.md | upgrades/side-effects/two-honest-answers-and-a-lean-backup.eli16.md |

The members share no file. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** each corrects one thing that was seen or measured on a running server or in a report, and they are independent. One test run serves them, and each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; no member reads what another one writes.
- **Which setting removes it?** None is needed; a revert does.

## Side-effects questions

1. **Over-block:** nothing new is refused.
2. **Under-block:** If Telegram names no size, the old text is sent. The server itself still stops waiting for Slack after 30 seconds and then answers uncertain, and the second address for replies, from a private session, keeps the ordinary limit of the server. Files git already keeps stay there; while the copy is being filled, a backup in exactly that moment could still take in part of it.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** no member gains authority. See docs/signal-vs-authority.md.
5. **Interactions:** none between the members; they share no file. The limit of the server for this address is 120 seconds, so the server answers first.
6. **External surfaces:** one new sentence in the conversation; a slow reply into Slack no longer ends as uncertain while the server is still working; one more small file in the folder of the copy.
7. **Multi-machine posture:** machine-local by design, as in the members' records.
8. **Rollback cost:** revert the commit, or one member's files. No migration.

## Framework generality

None of the three changes depends on the program that runs in a session: claude-code, codex-cli and gemini-cli are treated alike.

## Self-action

unbounded-self-action: no timer or job is added.

## Tests

- The file that is too large: without the repair 21 of 25 cases of the two test files pass and exactly the four planned ones fail; with it all 3204 cases of the 270 named files pass (2410 unit, 468 integration, 326 end to end), none skipped.
- The reply into Slack: without the repair 8 of 10 cases of the two test files pass and exactly the two planned ones fail; with it all 247 cases of the 19 named files pass (236 unit, 4 integration, 7 end to end), none skipped.
- The kept copy: without the repair 73 of 76 cases of the test file pass and exactly the three planned ones fail; with it all 1250 cases of the 8 named files pass (1241 unit, 6 integration, 3 end to end), none skipped.

## 6b. Operator-surface quality

One new sentence in Telegram; no new button.

## 6c. Delight the user

The owner hears why a large file cannot be read, a slow reply in Slack is waited for, and the hourly backup stays lean.

No visible change: no rendered screen differs.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop, timer or retry. The script for Slack keeps its number of attempts and only waits longer for one answer.

## Seen before

- **Searched:** see each member's section, by its author (2026-12-25).
- **Found:** see each member's section.
- **Differs:** each correction stands in the one place where the gap was.

## Constitution check

Checked once for each change on 25 December 2026, all three runs completed; every point is answered in the member's record: one for the file that is too large, one for the reply into Slack, two for the kept copy.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

## Member: A file that is too large for Telegram bots is answered with the reason

- **Harm:** Telegram does not let a bot fetch a file of more than 20 MB. When an owner sent such a file, the agent answered "Received by Instar.", or it asked for the same file again. The first is not true, and the second can never work.
- **Smallest change:** when the fetching has failed and Telegram itself named a size over 20 MB, one sentence says so and asks for a smaller file or a link.
- **Left out on purpose:** a check before the fetching, any help with large files, and the caption when the server asks Telegram by itself: there it is lost together with the file, as today.

### Summary of the change

oversizedDocumentNotice returns the sentence for a named size over 20 MB. Lifeline and server polling use it after a failed download in place of the old text. Tier 1.

### Decision-point inventory

None added.

### 1. Over-block

None. The change refuses nothing.

### 2. Under-block

If Telegram names no size, the old text is sent.

### 3. Level-of-abstraction fit

Simplest sound route: the shared list of fixed notices, used by both ways a message arrives.

### Framework generality

No difference between claude-code, codex-cli and gemini-cli.

### 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

S898 also changes the Telegram adapter and comes later; it is never open together with this change.

### 6. External surfaces

One new sentence in the conversation.

### 7. Multi-machine posture

The same on every machine.

### 8. Rollback cost

Revert the commit. No migration or state repair.

### Conclusion

An answer that is true costs one sentence. One report of 21 December names the limit and the missing answer. On the code of today a document of one byte over 20 MB is answered with "Received by Instar." in the new test.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. No loop, no memory and no write is added.

### Evidence pointers

tests/unit/unreadable-kind-notice.test.ts, tests/unit/lifeline/refused-forward-no-delivered.test.ts. One report of 21 December names the limit and the missing answer. On the code of today a document of one byte over 20 MB is answered with "Received by Instar." in the new test.

### Seen before

- **Searched:** both places that fetch documents from Telegram, the list of fixed notices, and what has landed since the report.
- **Found:** videos and sound files already get an honest answer since a change of 24 December. Documents were left.
- **Differs:** no new limit of our own; the size comes from Telegram and is only read after a failure.

### Constitution check

One completed run, 112 standards, one possible point. It is answered here; the code stays.

- **Was the sentence seen in a real Telegram conversation?** Not yet, and this record does not claim it. The tests drive the real receiving code of both ways a message arrives, with a failed download, and look at the text that is handed to the sending. The sending itself is unchanged and is the one every other fixed notice uses. The change carries no new switch and refuses nothing; if the sentence were wrong, a revert brings back the text of today.

### Second-pass review

**Reviewer:** Increasing Throughput. It shortened the server path to one line, so it is not an independent reader. The independent reading is the one of Ladder Operations.

**Verdict:** PASS on the code, on 25 December 2026, by reading. The proof are the runs named in this record, not this reading.

1. The sentence is only sent after the download has really failed.
2. The size comes from Telegram. Exactly 20 MB, less, or no size at all keep the text of today.
3. What is passed on to the session, the record of the failure and the message kept for later are unchanged.
4. The sentence stands in the list of fixed notices, so it does not count as an answer of the agent.

Tier 1. Runtime file: src/lifeline/TelegramLifeline.ts, src/messaging/TelegramAdapter.ts, src/messaging/userNotices.ts. Test file: tests/unit/unreadable-kind-notice.test.ts, tests/unit/lifeline/refused-forward-no-delivered.test.ts.

- **Harm removed.** Telegram does not let a bot fetch a file of more than 20 MB. When an owner sent such a file, the agent answered "Received by Instar.", or it asked for the same file again. The first is not true, and the second can never work.
- **Smallest change.** When the fetching has failed and Telegram itself named a size over 20 MB, one sentence says so and asks for a smaller file or a link.
- **Left out on purpose.** A check before the fetching, any help with large files, and the caption when the server asks Telegram by itself: there it is lost together with the file, as today.
- **Over-block and under-block.** Someone who sends several large files gets the sentence for each of them.
- **Failure.** If the sentence cannot be sent, nothing else changes; the failure is still recorded as today.
- **Does the server wait?** No.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The same on every machine.
- **External surfaces.** One new sentence in the conversation.
- **Rollback.** Revert the commit. No migration or state repair.

### Seen before

- **Searched:** both places that fetch documents from Telegram, the list of fixed notices, and what has landed since the report.
- **Found:** videos and sound files already get an honest answer since a change of 24 December. Documents were left.
- **Differs:** no new limit of our own; the size comes from Telegram and is only read after a failure.

### Constitution check

One completed run, 112 standards, one possible point. It is answered here; the code stays.

- **Was the sentence seen in a real Telegram conversation?** Not yet, and this record does not claim it. The tests drive the real receiving code of both ways a message arrives, with a failed download, and look at the text that is handed to the sending. The sending itself is unchanged and is the one every other fixed notice uses. The change carries no new switch and refuses nothing; if the sentence were wrong, a revert brings back the text of today.

### Framework generality

No difference between claude-code, codex-cli and gemini-cli.

## Member: A reply into Slack waits as long as the server may need

- **Harm:** the script that sends a reply into Slack hangs up after 35 seconds. The server may work on a reply for up to 120 seconds, because it is read once more before it goes out. The agent then does not know whether the message arrived.
- **Smallest change:** the script waits 125 seconds, the same as the one for Telegram.
- **Left out on purpose:** the time limits of the server, what counts as uncertain, and the number of attempts.

### Summary of the change

curl --max-time 35 becomes 125 in slack-reply.sh; the checksum of the script shipped until now is added so that unedited copies are upgraded. Tier 1.

### Decision-point inventory

None added.

### 1. Over-block

None. The change refuses nothing.

### 2. Under-block

Two limits stay. The server itself stops waiting for Slack after 30 seconds and then answers uncertain (a report of 15 December describes that). And the second address for replies, from a private session, keeps the ordinary limit of the server; the two reports about time limits both name a channel, so they went to the first address. A caller that itself waits only 120 seconds can end the script before the answer comes; that is as uncertain as today.

### 3. Level-of-abstraction fit

Simplest sound route: the one place that sets how long the sender waits.

### Framework generality

No difference between claude-code, codex-cli and gemini-cli.

### 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The limit of the server for this address is 120 seconds, so the server answers first.

### 6. External surfaces

None on a page. The agent gets an answer in more cases.

### 7. Multi-machine posture

The script talks to the server on the same machine, as before.

### 8. Rollback cost

Revert the commit. No migration or state repair.

### Conclusion

The same number as in the script for Telegram; the change needs no further care. One report of 21 December 2026: two replies ended after 35 seconds as uncertain, and the message appeared in Slack later.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. No state is kept.

### Evidence pointers

tests/unit/slack-reply-delivery-id-script.test.ts, tests/integration/slack-reply-relay-migration.test.ts. One report of 21 December 2026: two replies ended after 35 seconds as uncertain, and the message appeared in Slack later.

### Seen before

- **Searched:** the scripts for the other messengers, the limits of the server for each of them, all stored reports about Slack and time limits, what has landed on this script, and open changes.
- **Found:** the script for Telegram already waits 125 seconds for the same reason; the one for Slack was left behind.
- **Differs:** the same number now stands in the second place too.

### Constitution check

One completed run, 112 standards, one possible point. It is answered here; the code stays.

- **Is 125 seconds a number without a reason?** It follows from the limit of the server. The server ends its work on such a reply after 120 seconds at the latest and then answers. The sender has to wait a little longer than that, or it hangs up just before the answer. Five seconds are for the way there and back on the same machine. The limit for the way to Slack itself is another one, inside the server, and stays as it is.

### Second-pass review

**Reviewer:** Increasing Throughput. It approved the size of the change and took one line out, so this is not an independent reading. The independent reading is the one of Ladder Operations.

**Verdict:** PASS on the code, on 25 December 2026, by reading. The proof are the runs named in this record, not this reading.

1. The server ends a reply after 120 seconds at the latest; the script waits five seconds longer, so the answer of the server arrives first.
2. When the limit is reached or the line breaks, the reply stays uncertain and is not sent a second time.
3. The checksum in the list was compared with the script on the main line of today; it is the same.
4. A script the owner has changed is not replaced; a test asks for that.

Tier 1. Runtime file: src/templates/scripts/slack-reply.sh, src/core/SlackReplyRelayInstaller.ts. Test file: tests/unit/slack-reply-delivery-id-script.test.ts, tests/integration/slack-reply-relay-migration.test.ts.

- **Harm removed.** The script that sends a reply into Slack hangs up after 35 seconds. The server may work on a reply for up to 120 seconds, because it is read once more before it goes out. The agent then does not know whether the message arrived.
- **Smallest change.** The script waits 125 seconds, the same as the one for Telegram.
- **Left out on purpose.** The time limits of the server, what counts as uncertain, and the number of attempts.
- **Over-block and under-block.** If the server really hangs, the script waits longer until it says so.
- **Failure.** When the time is up or the line breaks, the reply stays uncertain, as before, and is not sent twice.
- **Does the server wait?** At most 90 seconds longer, and only when the server gives no answer.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The script talks to the server on the same machine, as before.
- **External surfaces.** None on a page. The agent gets an answer in more cases.
- **Rollback.** Revert the commit. No migration or state repair.

### Seen before

- **Searched:** the scripts for the other messengers, the limits of the server for each of them, all stored reports about Slack and time limits, what has landed on this script, and open changes.
- **Found:** the script for Telegram already waits 125 seconds for the same reason; the one for Slack was left behind.
- **Differs:** the same number now stands in the second place too.

### Constitution check

One completed run, 112 standards, one possible point. It is answered here; the code stays.

- **Is 125 seconds a number without a reason?** It follows from the limit of the server. The server ends its work on such a reply after 120 seconds at the latest and then answers. The sender has to wait a little longer than that, or it hangs up just before the answer. Five seconds are for the way there and back on the same machine. The limit for the way to Slack itself is another one, inside the server, and stays as it is.

### Framework generality

No difference between claude-code, codex-cli and gemini-cli.

## Member: The kept copy of an update stays out of git

- **Harm:** every machine keeps one checked copy of the version it runs. On agents that ignore only the installation folder itself, the hourly backup into git takes in this copy as well, tens of thousands of files. When the copy is replaced later, the start of the server has to work off every one of these files, and starts take many minutes.
- **Smallest change:** the copy carries its own small rule file that tells git to leave this folder alone. Copies that already exist get the file at the next check, without being built again.
- **Left out on purpose:** the settings of the owner for git, the copy itself, how it is checked and restored, and files git already keeps.

### Summary of the change

keepCopyLocal writes .gitignore with * into the staging folder right before the publishing rename, and into recorded copies that pass the ownership check. manifestOf passes over exactly this file at the top level. Tier 1.

### Decision-point inventory

None added.

### 1. Over-block

None. The change refuses nothing.

### 2. Under-block

Files that git already keeps stay there; the rule file does not change that. While the copy is being filled, its working folder has no such file yet, so a backup in exactly that moment could still take in part of it.

### 3. Level-of-abstraction fit

Simplest sound route: the module that builds and owns the copy; the backup needs no knowledge of it.

### Framework generality

No difference between claude-code, codex-cli and gemini-cli.

### 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

A restore takes the rule file along into the installation folder, which git leaves alone already or now does. The check of the copy passes over the file, so older and newer copies stay valid.

### 6. External surfaces

None on a page. In the folder of the copy there is one more small file.

### 7. Multi-machine posture

Each machine keeps its own copy, as before.

### 8. Rollback cost

Revert the commit. No migration or state repair.

### Conclusion

The rule lies where the files lie and needs no change to anything that belongs to the owner. Two reports of 22 and 23 December 2026. In one a start took 415 seconds; in the other about 35,000 files of the copy were in git and the server was started again and again.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. One file per copy, written once and removed together with the copy.

### Evidence pointers

tests/unit/held-in-service-copy.test.ts. Two reports of 22 and 23 December 2026. In one a start took 415 seconds; in the other about 35,000 files of the copy were in git and the server was started again and again.

### Seen before

- **Searched:** every place that builds, checks, restores or removes the kept copy, every use of its name, the hourly backup, and what has landed on it since the reports.
- **Found:** the ignore list written for new agents names the installation folder, not the kept copy; older agents have lists of their own.
- **Differs:** no change to a list that belongs to the owner; the rule travels with the copy.

### Constitution check

One completed run, 112 standards, two possible points. They are answered here; the code stays.

- **Are "exactly one file" and "at most two bytes" limits without a reason?** They are not limits on the agent or its owner. They say which file the check of the copy may pass over: the one this change writes itself, which is two bytes long. Anything else still counts, so a changed copy is noticed. A wider exception would weaken the check. The single warning is what happens when one write fails, not a cap.
- **Why does each machine keep its own copy?** The copy is the version this machine runs, kept so that it can start again without a network. A copy on another machine could not serve that, and machines may run different versions for a while. This was so before; the change keeps the files out of the shared history, where they never belonged.

### Second-pass review

**Reviewer:** Increasing Throughput. The idea of a rule file inside the copy came from there, so this is not an independent reading. The independent reading is the one of Ladder Operations.

**Verdict:** PASS on the code, on 25 December 2026, by reading. The proof are the runs named in this record, not this reading.

1. The check of the copy passes over exactly one file: the rule file at the top level, at most two bytes, with the expected text or its beginning. Any other rule file still counts, so a changed copy is still noticed.
2. An existing copy gets the file only after its full ownership check and while the lock is still held. An existing rule is never overwritten.
3. A failed write warns once and stops nothing. The copy matters more than a tidy git.
4. Two limits stay and are named in this record: files git already keeps, and the working folder while it is being filled.

Tier 1. Runtime file: src/core/HeldInServiceCopy.ts. Test file: tests/unit/held-in-service-copy.test.ts.

- **Harm removed.** Every machine keeps one checked copy of the version it runs. On agents that ignore only the installation folder itself, the hourly backup into git takes in this copy as well, tens of thousands of files. When the copy is replaced later, the start of the server has to work off every one of these files, and starts take many minutes.
- **Smallest change.** The copy carries its own small rule file that tells git to leave this folder alone. Copies that already exist get the file at the next check, without being built again.
- **Left out on purpose.** The settings of the owner for git, the copy itself, how it is checked and restored, and files git already keeps.
- **Over-block and under-block.** An owner who wants the copy in git on purpose has to add it by hand.
- **Failure.** If the rule file cannot be written, the copy is made all the same, with one line in the log.
- **Does the server wait?** No.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each machine keeps its own copy, as before.
- **External surfaces.** None on a page. In the folder of the copy there is one more small file.
- **Rollback.** Revert the commit. No migration or state repair.

### Seen before

- **Searched:** every place that builds, checks, restores or removes the kept copy, every use of its name, the hourly backup, and what has landed on it since the reports.
- **Found:** the ignore list written for new agents names the installation folder, not the kept copy; older agents have lists of their own.
- **Differs:** no change to a list that belongs to the owner; the rule travels with the copy.

### Constitution check

One completed run, 112 standards, two possible points. They are answered here; the code stays.

- **Are "exactly one file" and "at most two bytes" limits without a reason?** They are not limits on the agent or its owner. They say which file the check of the copy may pass over: the one this change writes itself, which is two bytes long. Anything else still counts, so a changed copy is noticed. A wider exception would weaken the check. The single warning is what happens when one write fails, not a cap.
- **Why does each machine keep its own copy?** The copy is the version this machine runs, kept so that it can start again without a network. A copy on another machine could not serve that, and machines may run different versions for a while. This was so before; the change keeps the files out of the shared history, where they never belonged.

### Framework generality

No difference between claude-code, codex-cli and gemini-cli.
