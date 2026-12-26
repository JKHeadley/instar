# Side-Effects Review — Group: the undelivered list no longer stops the server, and temporary files stay local

**Version / slug:** `group-undelivered-list-temporary-files-prompt-wait`

**Change class:** correction — corrects: observed: on 26 December 2026 one request for the list of undelivered messages held the server for 13.9 seconds; on 25 and 26 December 2026 one computer kept unfinished Git files of 0.4 to 1.25 GB after eleven server starts; a prompt that ran out of time reported the general limit although the caller had set another one — surface: the request for the list of undelivered messages between agents and the synchronisation of an agent between its computers and the error text of a prompt that did not complete

1. **Harm, one per member:** (1) A request for the list of undelivered messages between agents read every file one after the other, and the server answered nobody else until the last one was read. Seen once, on 26 December 2026: 13.9 seconds. (2) The folder for temporary files was offered to the synchronisation between computers. On 25 and 26 December 2026 one computer held a temporary file of 1.28 GB there, and eleven server starts each left an unfinished Git file of 0.4 to 1.25 GB. The large temporary file was probably packed again at each start; that was read in the code, not measured. (3) A caller can set its own limit for a prompt. When that limit ran out, the error still named the general setting, so whoever read it looked for a delay of the wrong length.
2. **Smallest change:** (1) The list uses the reader that the inbox already has. It reads sixteen files at a time and lets the server answer in between. (2) Two entries in the list of what is not synchronised: the folder itself and everything in it. (3) The error takes its number from the wait that was used.
3. **Left out:** (1) The order of the list, its filters and pages, the clean-up after thirty days, and every other list. (2) Nothing is deleted or moved. The time limit for Git, the older fallback, deletions and conflicts stay as they are. (3) Every limit, and how long a prompt waits. The numbers a program reads from the error were right before.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| The list uses the reader in portions that the inbox already has | group-undelivered-list-temporary-files-prompt-wait.md | upgrades/side-effects/undelivered-list-temporary-files-prompt-wait.eli16.md |
| The folder for temporary files is on the list of what is not synchronised | group-undelivered-list-temporary-files-prompt-wait.md | upgrades/side-effects/undelivered-list-temporary-files-prompt-wait.eli16.md |
| The error text takes its number from the wait that was used | group-undelivered-list-temporary-files-prompt-wait.md | upgrades/side-effects/undelivered-list-temporary-files-prompt-wait.eli16.md |

The members share no file. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** each corrects one thing that was seen on a running computer or in a report, and they are independent. One test run serves them, and each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; no member reads what another one writes.
- **Which setting removes it?** None is needed; a revert does.

## Side-effects questions

1. **Over-block:** It covers the folder for temporary files of an agent and nothing else.
2. **Under-block:** A request without a limit still returns everything, and turning a very long list into text still happens in one go. If Git cannot give the list of changed files at all, the older fallback still hands over whole folders. Unfinished Git files that already exist are not removed. Older lines in the log keep the number they were written with.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** no member gains authority. See docs/signal-vs-authority.md.
5. **Interactions:** none between the members; they share no file. The inbox uses the same reader as before, under a common name, and still counts files it could not read. A file beside the folder with a similar name is still synchronised. The error keeps its kind, its duration and its stored limit.
6. **External surfaces:** the request for the list of undelivered messages, with the same answer as before; which files an agent hands over between its computers; one error text in the server log.
7. **Multi-machine posture:** as in the members' records: each machine lists its own messages and applies the list of folders to its own files. Fewer files are shared than before.
8. **Rollback cost:** revert the commit, or one member's files. No migration.

## Framework generality

The list of undelivered messages and the synchronisation belong to the server and are the same for claude-code, codex-cli and gemini-cli. The error text belongs to the interactive Claude pool; other ways of running a prompt write their own text.

## Self-action

unbounded-self-action: no timer or job is added.

## Tests

- The list of undelivered messages: without the change exactly the two planned cases fail. With it, joined with the main branch of 26 December, 823 unit, 406 integration and 130 end-to-end cases pass; 11 cases are switched off in the main branch itself.
- The synchronisation: without the change exactly the one planned case fails. With it, joined with the main branch of 26 December, all 1530 cases of the named files pass.
- The error of a prompt: without the change exactly the one planned case of nine fails. With it all 118 cases of the named files pass, none skipped.

## 6b. Operator-surface quality

No new text or button. One error text in the server log names another number.

## 6c. Delight the user

What was wrong or incomplete is right.

No visible change: no rendered screen differs.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop, timer or retry. The list is read by the request that asks for it.

## Seen before

- **Searched:** see each member's section, by its author (2026-12-26).
- **Found:** see each member's section.
- **Differs:** each correction stands in the one place where the gap was.

## Constitution check

Checked once for each change on 26 December 2026, every run completed; every point is answered in the member's record: one run for the list of undelivered messages, four possible points, all answered in the record, one run for the temporary files, one possible point, answered in the record, one run for the error text, two possible points, both answered in the record.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

## Member: The list of undelivered messages no longer stops the server

- **Harm:** a request for the list of undelivered messages between agents read every file of the folder one after the other, and the server answered nothing else until the last one was read. Seen once, on 26 December 2026: 13.9 seconds in this request.
- **Smallest change:** the list now uses the reader that the inbox already has. It reads sixteen files at a time and lets the server answer in between. Both share it, so the file gets shorter.
- **Left out on purpose:** the order of the list, its filters, limit and offset, the clean-up after thirty days, and every other list. A request without a limit still returns everything.

### Summary of the change

MessageStore.ts: the inbox reader takes the folder as an argument and returns the messages with the number of skipped files; queryDeadLetters uses it instead of its own synchronous loop. Tier 1, the lightest of the review levels: an existing reader serves a second list, undone by a revert.

### Decision-point inventory

None. No decision is made; files are read.

### 1. Over-block

None. Nothing is refused or held back.

### 2. Under-block

A request without a limit still turns the whole finished list into one text in one go, as before.

### 3. Level-of-abstraction fit

Simplest sound route: the one function that reads this folder as a list.

### Framework generality

The change is in the server's message store. It is the same on every framework, claude-code, codex-cli or gemini-cli.

### 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

Between two portions a message may be added or removed. An added one is not in the list, a removed one is left out. Both could happen just before or after the request until now.

### 6. External surfaces

GET /messages/dead-letter. The answer has the same form and the same order. The inbox uses the same reader as before, now under a common name.

### 7. Multi-machine posture

Each machine lists its own undelivered messages, as before. Nothing new is stored or shared.

### 8. Rollback cost

Revert the commit. Nothing is stored in a new form.

### Conclusion

The list is read in portions, and the server keeps answering. The standstill was read in the server's own log on 26 December 2026. The new case counts how often the event loop turns while 2000 made-up messages are read; it measures no time.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. No timer or loop is added. At most sixteen files are open at once for one request.

### Evidence pointers

tests/unit/message-store.test.ts. The standstill was read in the server's own log on 26 December 2026. The new case counts how often the event loop turns while 2000 made-up messages are read; it measures no time.

### Seen before

- **Searched:** every caller of the list in the source, the dashboard, the scripts and the documents, all other places in the same file that read a whole folder, open pull requests and the history of the file.
- **Found:** no page and no script of the product asks for this list. It is a documented request that an agent or a person makes. The inbox had the same fault earlier and got its reader in portions then.
- **Not a repeat:** the earlier work changed the inbox, the retry scan and the clean-up. This list was left out.
- **Honest limit:** the list of conversation threads in the same file is still read in one go. No standstill by it is known, so it stays as it is.

### Constitution check

One completed run, 113 standards, four possible points, all answered. No code changed after it.

- **Is sixteen files at a time proven to be the right number?** It is not claimed to be the best. It is the bound the inbox reader already uses, and the harm here was that nothing else could run during the reading, not that the reading was slow. A size that adapts to the machine would be a new mechanism without a known need.
- **Is there a ceiling over several requests at once, and over the size of the answer?** No, and the change does not claim one. Each request opens at most sixteen files. A request without a limit still returns everything, and that list was held in memory before as well.
- **Do counted turns of the event loop prove that other requests are answered?** They prove that the reading gives way, which it never did before. The whole way through the server is looked at once after the installation: another request is timed while the list is read. Until then no figure for it is claimed.
- **Is the cause of the repeated fault named?** Yes. The inbox got a reader in portions, and this list kept its own loop beside it. Now both use one reader, so this list cannot fall behind again. The list of conversation threads still has a loop of its own. It is named in this record; no standstill by it is known.

### Second-pass review

**Reviewer:** No Security Stalls, a session that did not write the change, read the code on 26 December 2026.

**Verdict:** PASS on the code

1. The shared reader keeps the order of the folder, so the sorting gives the same result. Filters and page are untouched.
2. A folder that does not exist gives an empty list and sets the inbox warning back to zero, as before. Other errors are thrown, as before.
3. At most sixteen files are open at once.
4. Broken undelivered messages do not count into the warning of the inbox.
5. Both new cases must fail on the old code: there the reading never gives the event loop a turn, and it never lists the folder asynchronously.

Tier 1. Runtime file: src/messaging/MessageStore.ts. Test file: tests/unit/message-store.test.ts.

- **Harm removed.** A request for the list of undelivered messages between agents read every file of the folder one after the other, and the server answered nothing else until the last one was read. Seen once, on 26 December 2026: 13.9 seconds in this request.
- **Smallest change.** The list now uses the reader that the inbox already has. It reads sixteen files at a time and lets the server answer in between. Both share it, so the file gets shorter.
- **Left out on purpose.** The order of the list, its filters, limit and offset, the clean-up after thirty days, and every other list. A request without a limit still returns everything.
- **Over-block and under-block.** Over-block: none, nothing is refused. Under-block: turning a very long finished list into text still happens in one go.
- **Failure.** A file that cannot be read is left out, as before. A folder that does not exist gives an empty list. If the folder itself cannot be read for another reason, the request answers with an error, as before.
- **Does the server wait?** The server no longer waits. The request itself takes about as long as before, or less, because sixteen files are read side by side.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each machine lists its own undelivered messages, as before. Nothing new is stored or shared.
- **External surfaces.** GET /messages/dead-letter. The answer has the same form and the same order. The inbox uses the same reader as before, now under a common name.
- **Rollback.** Revert the commit. Nothing is stored in a new form.

### Seen before

- **Searched:** every caller of the list in the source, the dashboard, the scripts and the documents, all other places in the same file that read a whole folder, open pull requests and the history of the file.
- **Found:** no page and no script of the product asks for this list. It is a documented request that an agent or a person makes. The inbox had the same fault earlier and got its reader in portions then.
- **Not a repeat:** the earlier work changed the inbox, the retry scan and the clean-up. This list was left out.
- **Honest limit:** the list of conversation threads in the same file is still read in one go. No standstill by it is known, so it stays as it is.

### Constitution check

One completed run, 113 standards, four possible points, all answered. No code changed after it.

- **Is sixteen files at a time proven to be the right number?** It is not claimed to be the best. It is the bound the inbox reader already uses, and the harm here was that nothing else could run during the reading, not that the reading was slow. A size that adapts to the machine would be a new mechanism without a known need.
- **Is there a ceiling over several requests at once, and over the size of the answer?** No, and the change does not claim one. Each request opens at most sixteen files. A request without a limit still returns everything, and that list was held in memory before as well.
- **Do counted turns of the event loop prove that other requests are answered?** They prove that the reading gives way, which it never did before. The whole way through the server is looked at once after the installation: another request is timed while the list is read. Until then no figure for it is claimed.
- **Is the cause of the repeated fault named?** Yes. The inbox got a reader in portions, and this list kept its own loop beside it. Now both use one reader, so this list cannot fall behind again. The list of conversation threads still has a loop of its own. It is named in this record; no standstill by it is known.

### Framework generality

The change is in the server's message store. It is the same on every framework, claude-code, codex-cli or gemini-cli.

## Member: Temporary files stay on their own computer

- **Harm:** An agent on several computers keeps its files the same through Git. Folders with logs and with the installed program are left out of that; the folder for temporary files was not. On 25 and 26 December 2026 one computer held a temporary file of 1.28 GB there. Eleven server starts each left an unfinished Git file of 0.4 to 1.25 GB, about 10 GB in 24 hours. That the large file caused them was read in the code, not measured.
- **Smallest change:** Two entries in the list of generated files: the folder .instar/tmp itself and everything in it. Both are needed, because Git reports a new folder as a whole and the comparison drops the slash at its end.
- **Left out on purpose:** Nothing is deleted and no file is moved. The list is the only thing that changes; the time limit for Git, the fallback when Git gives no status, deletions and the handling of conflicts stay as they are.

### Summary of the change

DEFAULT_GENERATED_PATTERNS in FileClassifier.ts gets .instar/tmp and .instar/tmp/. GitSync filters both the new folder and changed files in it before staging.

### Decision-point inventory

A general rule for bare folder names of every entry was proposed and left out: the same list also takes entries that people add themselves, so it would reach further than the fault.

### 1. Over-block

A file that somebody deliberately put into the folder for temporary files is no longer copied to other computers. No writer in the program does that.

### 2. Under-block

Three ways stay open and are older than this change. If the status of the changed files fails or is empty, the original folders are handed over unfiltered. A tracked file that is deleted is still passed on. What was already staged before goes into the next commit. This record therefore does not claim that the affected computer is repaired.

### 3. Level-of-abstraction fit

Simplest sound route: The list is the one place that decides which files are generated; both the ordinary synchronisation and its handling of conflicts read it.

### Framework generality

What only one computer needs stays on that computer.

### 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

In a conflict about a file of this folder the local version is kept, as for every other entry of the list.

### 6. External surfaces

None. Nothing a person sees changes.

### 7. Multi-machine posture

Each computer applies the list to its own files before it hands them to Git. Computers on an older version go on offering the folder until they are updated.

### 8. Rollback cost

Revert the commit. No stored file changes its form.

### Conclusion

Temporary files are treated like logs: they belong to one computer. After the installation the affected computer is read at its next longer start: the size of unfinished Git files before and after, and how long the first synchronisation takes.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. No loop, timer or message is added.

### Evidence pointers

tests/unit/GitSync.test.ts. After the installation the affected computer is read at its next longer start: the size of unfinished Git files before and after, and how long the first synchronisation takes.

### Seen before

- **Searched:** every writer to that folder in the program, and whether one of its files is needed on another computer.
- **Found:** short-lived text files that a local command reads and then removes. Other folders for temporary files lie elsewhere.
- **Changed:** the folder stays local. A neighbour with a similar name, such as tmp-notes.md, is still synchronised, and the test shows it.

### Constitution check

One completed run, 113 rules checked. It named one possible point and no certain fault:

- **No Deferrals.** The affected computer is read only after the installation, because the size of what a start leaves behind can only be measured at a start with this change. That reading is not left open: the session that looks after the computers has taken it on, names the next longer start for it and reports the number. The change does not depend on it, since the folder belongs to one computer in any case.

### Second-pass review

**Reviewer:** No Security Stalls, a separate session that did not write the code. Disk Steward read the meaning independently.

**Verdict:** PASS on the code and PASS on the meaning, on 26 December 2026, by reading the change, the comparison with the list and every place where the synchronisation chooses files. The proof is the run named in this record, not this reading.

1. Both entries are needed: one catches everything inside, the other the bare folder after its slash is dropped.
2. A neighbour whose name only begins the same way stays in the synchronisation.
3. The one writer found keeps local text files there for a moment, so nothing is lost by leaving them at home.
4. The fallback after a failed or empty status is older and unfiltered. It is named here; the record does not claim that the affected computer is repaired.

Tier 1. Runtime file: src/core/FileClassifier.ts. Test file: tests/unit/GitSync.test.ts.

- **Harm removed.** An agent on several computers keeps its files the same through Git. Folders with logs and with the installed program are left out of that; the folder for temporary files was not. On 25 and 26 December 2026 one computer held a temporary file of 1.28 GB there. Eleven server starts each left an unfinished Git file of 0.4 to 1.25 GB, about 10 GB in 24 hours. That the large file caused them was read in the code, not measured.
- **Smallest change.** Two entries in the list of generated files: the folder .instar/tmp itself and everything in it. Both are needed, because Git reports a new folder as a whole and the comparison drops the slash at its end.
- **Left out on purpose.** Nothing is deleted and no file is moved. The list is the only thing that changes; the time limit for Git, the fallback when Git gives no status, deletions and the handling of conflicts stay as they are.
- **Over-block and under-block.** It covers the folder .instar/tmp of an agent and nothing else.
- **Failure.** If Git cannot give the list of changed files at all, the older fallback still hands over whole folders, and the temporary one could be among them. In the five starts read on the computer concerned that did not happen.
- **Does the server wait?** Nobody waits. The first synchronisation after a start may become shorter.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each computer applies the list to its own files before it hands them to Git. Computers on an older version go on offering the folder until they are updated.
- **External surfaces.** None. Nothing a person sees changes.
- **Rollback.** Revert the commit. No stored file changes its form.

### Seen before

- **Searched:** every writer to that folder in the program, and whether one of its files is needed on another computer.
- **Found:** short-lived text files that a local command reads and then removes. Other folders for temporary files lie elsewhere.
- **Changed:** the folder stays local. A neighbour with a similar name, such as tmp-notes.md, is still synchronised, and the test shows it.

### Constitution check

One completed run, 113 rules checked. It named one possible point and no certain fault:

- **No Deferrals.** The affected computer is read only after the installation, because the size of what a start leaves behind can only be measured at a start with this change. That reading is not left open: the session that looks after the computers has taken it on, names the next longer start for it and reports the number. The change does not depend on it, since the folder belongs to one computer in any case.

### Framework generality

What only one computer needs stays on that computer.

## Member: An error about a prompt names the wait that applied

- **Harm:** A caller can set its own limit for a prompt. When that limit ran out, the error still named the general setting. Whoever read it looked for a delay of the wrong length and changed a setting that had not applied.
- **Smallest change:** One line: the error text takes its number from the wait that was used. A comment at the top of the file names how it reads the terminal and what checks that, as the rule for such files asks.
- **Left out on purpose:** No limit changes, and no prompt waits longer or shorter. The numbers a program reads from the error were right before and stay as they are.

### Summary of the change

A person or an agent that reads the log sees the real limit.

### Decision-point inventory

The number is seconds, as before.

### 1. Over-block

None. No decision reads this text.

### 2. Under-block

Older log lines keep the old number.

### 3. Level-of-abstraction fit

Simplest sound route: The text is made where the wait is counted, from the same value.

### Framework generality

This is the error of the interactive Claude pool. Other ways of running a prompt write their own text.

### 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The error keeps its kind, its duration and its stored limit.

### 6. External surfaces

One error text in the server log.

### 7. Multi-machine posture

The error belongs to the machine that ran the prompt. Nothing is shared.

### 8. Rollback cost

Reverting brings the general number back into the text. Nothing is stored.

### Conclusion

One wrong number in one error text is corrected. After an installation, read the next such error in the server log and compare its number with the limit of the caller.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. Nothing waits for a person.

### Evidence pointers

tests/unit/providers/adapters/anthropic-interactive-pool/promptRunner.test.ts. After an installation, read the next such error in the server log and compare its number with the limit of the caller.

### Seen before

- **Searched:** every place that sets the limit of a prompt, and every place in the program and its tests that reads this error text.
- **Found:** one place builds the text, and nothing compares it with the old words. The limit stored in the same error was already the right one.
- **Changed:** the number in the text.

### Constitution check

One completed run, 113 standards, two possible points, both answered here; the code stays.

- **Is reading enough as proof?** It is not the proof. The new case runs the real function until its own limit is over and reads the error it throws. On the old code that case fails because the text says 30s; with the change it says 0.1s.
- **Does the check after an installation depend on somebody remembering it?** No. It stands in the list of looks owed after an installation, with an owner. The correctness of the text does not wait for it, because the case above runs with every full test.

### Second-pass review

**Reviewer:** Ladder Operations, a separate session that did not write the code.

**Verdict:** PASS, on 26 December 2026, by reading. The proof is in the runs named in this record.

1. The text now names the same wait that the error stores as its limit.
2. Nothing in the program or in the tests compares this error with its old words.
3. The new case fails on the old text, which says 30s, and not for another reason.
4. Added after the reading: a comment block at the top of the same file, asked for by the check of files that read a terminal. No code changed, and the green cases ran again on the new head.

Tier 1. Runtime file: src/providers/adapters/anthropic-interactive-pool/promptRunner.ts. Test file: tests/unit/providers/adapters/anthropic-interactive-pool/promptRunner.test.ts.

- **Harm removed.** A caller can set its own limit for a prompt. When that limit ran out, the error still named the general setting. Whoever read it looked for a delay of the wrong length and changed a setting that had not applied.
- **Smallest change.** One line: the error text takes its number from the wait that was used. A comment at the top of the file names how it reads the terminal and what checks that, as the rule for such files asks.
- **Left out on purpose.** No limit changes, and no prompt waits longer or shorter. The numbers a program reads from the error were right before and stay as they are.
- **Over-block and under-block.** Nothing is blocked. The same prompts end at the same moment as before.
- **Failure.** A limit below one second is written as a fraction, for example 0.1s.
- **Does the server wait?** No. The text is made after the wait has ended.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The error belongs to the machine that ran the prompt. Nothing is shared.
- **External surfaces.** One error text in the server log.
- **Rollback.** Reverting brings the general number back into the text. Nothing is stored.

### Seen before

- **Searched:** every place that sets the limit of a prompt, and every place in the program and its tests that reads this error text.
- **Found:** one place builds the text, and nothing compares it with the old words. The limit stored in the same error was already the right one.
- **Changed:** the number in the text.

### Constitution check

One completed run, 113 standards, two possible points, both answered here; the code stays.

- **Is reading enough as proof?** It is not the proof. The new case runs the real function until its own limit is over and reads the error it throws. On the old code that case fails because the text says 30s; with the change it says 0.1s.
- **Does the check after an installation depend on somebody remembering it?** No. It stands in the list of looks owed after an installation, with an owner. The correctness of the text does not wait for it, because the case above runs with every full test.

### Framework generality

This is the error of the interactive Claude pool. Other ways of running a prompt write their own text.
