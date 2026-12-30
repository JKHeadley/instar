# Side-Effects Review — Group: key store is asked less, right idle clock, a login change no longer doubles a record

**Version / slug:** `group-less-work-in-the-background-and-a-right-start-of-idle-time`

**Change class:** correction — corrects: observed: on 2026-12-29 the key program of the Mac was started again and again by a server at rest; on 2026-12-29 a trial with invented programs showed that a helper seen busy or unknown at one look was picked as idle long enough at the next one; when a conversation went on under another login, its whole record and all its attachments were written to the disk a second time — surface: a computer that runs an agent does less work in the background and a helper program is not ended right after it was in use and the disk of the computer the agent runs on

1. **Harm, one per member:** (1) The server reads its settings again every few seconds, and the secrets in them are resolved in a thread of its own. That thread was started for every read and ended after it. The secret store remembers the key of its file for a minute, but only inside one thread, so each read started the key program of the Mac anew, wrote to the disk and woke system services. (2) The server can end large helper programs that nobody has used for a while. When a helper was busy, or its state unknown, at one look and idle at the next, the whole time between the two looks was counted as idle. So a helper could be picked at its very first idle look, although it had been in use shortly before. (3) When an agent uses several logins, a conversation can go on under another one, and its record and attachments are copied to the place of the new login. On a Mac every copy was written out in full. Long conversations have large records, so each move cost their whole size again, and a full disk stops everything on that computer.
2. **Smallest change:** (1) The thread is kept between reads. It ends half a minute after its start, and at once on a time-out, an error, a change of a watched file, or when the reader closes. LIVE: on with the installation. (2) The server keeps only since when a helper is idle: the first look that finds it idle sets that moment, and a look that finds it busy or unknown removes it. LIVE: where the feature is switched on. (3) One asynchronous form of the copy the backups already use, one function for the plain files of a folder, and three places that call them. LIVE: on with the installation.
3. **Left out:** (1) The settings file and the encrypted file are read afresh on every read, as before. How long the secret store remembers a key, the time a read may take and the checks on its result stay as they are. (2) The limit, the setting that switches this on, the practice mode, the list of helpers that are never ended and the approval before one is ended. (3) Which record counts as the newest, when a copy is made at all, the rights of the files, the rule that a file already there is never touched, and the way of copying on Linux and Windows. Copies made before this change stay as large as they are.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| The settings reader keeps its thread between reads and asks the key store of the Mac far less often | group-less-work-in-the-background-and-a-right-start-of-idle-time.md | upgrades/side-effects/less-work-in-the-background-and-a-right-start-of-idle-time.eli16.md |
| A helper program counts as idle only from the moment it was first seen idle | group-less-work-in-the-background-and-a-right-start-of-idle-time.md | upgrades/side-effects/less-work-in-the-background-and-a-right-start-of-idle-time.eli16.md |
| A conversation that changes its login no longer takes its space twice | group-less-work-in-the-background-and-a-right-start-of-idle-time.md | upgrades/side-effects/less-work-in-the-background-and-a-right-start-of-idle-time.eli16.md |

The members share no file. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** all are small, share no file and stand on the same release, and they are independent. One test run serves them, and each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; no member reads what another one writes.
- **Which setting removes it?** For the settings reader a revert does. For the idle time a revert does. For the login change a revert does.

## Side-effects questions

1. **Over-block:** The settings reader refuses nothing that was accepted before. A helper is picked later than before or at the same time, never earlier. The login change refuses nothing.
2. **Under-block:** A key that is locked or removed in the key store alone, without any file changing, is noticed after less than a minute instead of within seconds. A helper that is used only between two looks and is idle at both still counts as idle all the time, as before. A record below eight mebibytes is copied in full as before, because a clone starts a program and a small copy is quick.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** What the thread does and how long a key is remembered is decided where it was. Whether a helper may be ended is still decided by the function that decided it before. Whose login receives a conversation is chosen by the same code as before. See docs/signal-vs-authority.md.
5. **Interactions:** none between the members; they share no file. A changed file ends the thread and marks the settings as out of date, in this order, so the next read cannot use a remembered key. After a helper was picked its time starts again, as before; a helper that is gone or not idle has no entry. If the clone fails or takes longer than thirty seconds, the full copy is made as before; the move waits for the copy as it did.
6. **External surfaces:** None to people for the settings reader; each agent process holds one small idle thread for up to half a minute; None to people for the idle time; where the feature is on, a helper stays a little longer after it was in use; None to people for the login change; the free space of a Mac no longer shrinks by the size of a conversation that changes its login.
7. **Multi-machine posture:** The key and the settings belong to the computer the agent runs on. The helper programs run on the computer that looks at them. Every computer copies on its own disk, and nothing is sent between computers.
8. **Rollback cost:** revert the commit, or one member's files. After a revert the thread is started for every read again; no stored form changes. After a revert the time between two looks counts as idle again. After a revert each copy is written in full again; cloned files are ordinary files and stay.

## Framework generality

The settings belong to the server and are read the same way for every agent program. The helper programs are looked at the same way for every agent program. The login change concerns the record of a Claude conversation; records of other programs are not copied by this code.

## Self-action

unbounded-self-action: one timer is added.

## Tests

- One case finds three reads answered by one thread; four more find the thread ended by a changed file, by a read that runs out of time, by its own half minute and by closing the reader. On the release this change is built on, joined with the main line of that evening, 61 test files ran on Linux: 822 cases, none failed; the three files that need a Mac ran there too. Without the change exactly the one new case fails.
- One case, once for a busy and once for an unknown first look, finds the helper picked only after the full limit. On the release this change is built on, joined with the main line of that evening, 79 test files ran on Linux: 1125 cases, none failed; the three files that need a Mac ran there too. Without the change exactly the two new cases fail.
- Without the change and joined with the main line, exactly four of the 19 cases of the test file fail: a long record is cloned at both places that ask for it, a folder of attachments is cloned in few calls, and a clone that dies half way ends in the full copy. With it all 526 cases of the 34 named files pass on Linux and on a Mac, none skipped.

## 6b. Operator-surface quality

No page for the settings reader. No page for the idle time. No page for the login change.

## 6c. Delight the user

What was wrong or incomplete is right.

No visible change: no rendered screen differs.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. One timer per thread is added; it ends that thread once and starts nothing. The settings are read at the same pace as before; one timer per thread ends that thread once. The looks at the helpers keep their pace. The login change adds no loop; one clone has a limit of thirty seconds.

## Seen before

- **Searched:** see each member's section, by its author.
- **Found:** see each member's section.
- **Differs:** The memory of the key existed; it ended with the thread after every read. The time was a sum with a last look; one moment replaces both. The helper for clones existed for the backups; it held up the server while it worked.

## Constitution check

Checked for each change by 29 December 2026 (one check for the settings reader; one check for the idle time; one check for the login change), every run completed; every point is answered in the member's record: One completed check for the settings reader with one finding, answered in its record, One completed check for the idle time with one finding, answered in its record, One completed check for the login change with four possible points, answered in its record.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

## Member: The settings reader keeps its thread between reads and asks the key store of the Mac far less often

- **Harm:** the server reads its settings again every few seconds. The secrets in them are resolved in a thread of its own. That thread was started for every single read and ended after it. The secret store remembers the key of its file for a minute, but only inside one thread, so that memory was always empty. Each read therefore started the key program of the Mac anew, several times a second on a computer at rest, and each start writes to the disk and wakes system services.
- **Smallest change:** the thread is kept between reads. It ends half a minute after its start, and at once on a time-out, an error, a change of a watched file, or when the reader closes.
- **Left out on purpose:** The settings file and the encrypted file are read afresh on every read, as before. How long the secret store remembers a key is not changed. The time a read may take, the checks on its result and the watch on the three files stay as they are.

### Summary of the change

The thread that resolves the secrets was started for every read of the settings and ended after it, so it remembered no key and started the key program of the Mac each time. It is now kept for half a minute and ends at once on a time-out, an error, a changed file or a close. Tier 1.

### Decision-point inventory

`may this thread be used again` — invariant; basis: enumerable-domain; evidence: it answered in time, no watched file has changed and its half minute is not over; there is no other input. `half a minute` — invariant; basis: external-constraint; evidence: a key may be held for one minute at most, and the longest read takes 25 seconds, so 30 seconds is the longest round time that stays below it.

### Two reads in a row, and what ends the thread

Two reads after each other are answered by the same thread, and the settings are still read from the disk each time. After a changed file, a time-out or half a minute the next read starts a new thread. When the reader closes, its thread ends too.

### 1. Over-block

None. Nothing is refused that was accepted before.

### 2. Under-block

A key that is locked or removed in the key store of the system alone, without any file changing, is noticed after less than a minute instead of within seconds. When a key is changed together with the encrypted file, the change of the file ends the thread and the next read uses the new key. If the thread itself prints a warning, a program that is about to end can wait for the rest of its half minute.

### 3. Level-of-abstraction fit

The place that started and ended the thread for every read now keeps it. What the thread does, and how long a key is remembered, is decided where it was.

### 4. Signal and authority

No new authority. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is moved, and no model call is added.

### 5. Interactions

A changed file ends the thread and marks the settings as out of date, in this order, so the next read cannot use a remembered key. A read that is under way is not cut off by the end of the half minute; its thread ends right after it. A new thread is started only when the old one is gone, as before.

### 6. External surfaces

None to people. Each agent process holds one small idle thread, about 11 MB, for up to half a minute at a time.

### 6b. Operator-surface quality

No operator surface.

### 6c. Delight the user

- Screenshots: no visible change — no screen changes; the server does less work in the background

### 7. Multi-machine posture

Machine-local by design: machine-local-justification: physical-credential-locality. The key and the settings read here belong to this computer.

### 8. Rollback cost

Revert the commit. No migration or state repair.

### Constitution check

One run of the constitution check on 2026-12-29, on the whole text without the numbers of the test runs: 1 finding. It changed no line of the program.

- Judgment Within Floors, the half minute for which a thread is kept: the outer limit is given and not chosen by us. The owner of the key rules allows a thread to hold the key for one minute at most, on every system. The longest read takes 25 seconds, and it is not cut off, so 30 seconds stay below that minute. Reads come every few seconds; reads further apart than 30 seconds lose nothing, they start a new thread as every read did before.

### Conclusion

While no file changes, the key store is asked about four times a minute per reader instead of twice at every read, and a change of a file is seen as soon as before.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. No loop is added: one timer per thread, which ends that thread once. No registered class names this fault.

### Evidence pointers

tests/unit/telegram-origin/config-reader.test.ts.

### Seen before

- **Searched:** every place that starts this thread, every caller of the reader, and the place that remembers the key.
- **Found:** one place starts the thread; the memory of the key lives inside it and ended with it.
- **Differs:** no second memory for the key; the existing one can now take effect.

### Second-pass review

**Reviewer:** the non-author reviewer, who did not write the change

PASS for the code on 2026-12-29 by a session that did not write it, after one round. It looked at a changed file during a read, two threads at once, an end between two reads, a close during a read, a failed decryption and the half minute ending during a read. No line of the program changed after the reading.

Tier 1. Runtime files: src/messaging/telegram-origin/OriginConfigReader.ts. Test file: tests/unit/telegram-origin/config-reader.test.ts.

- **Harm removed.** The server reads its settings again every few seconds. The secrets in them are resolved in a thread of its own. That thread was started for every single read and ended after it. The secret store remembers the key of its file for a minute, but only inside one thread, so that memory was always empty. Each read therefore started the key program of the Mac anew, several times a second on a computer at rest, and each start writes to the disk and wakes system services.
- **Smallest change.** The thread is kept between reads. It ends half a minute after its start, and at once on a time-out, an error, a change of a watched file, or when the reader closes.
- **Left out on purpose.** The settings file and the encrypted file are read afresh on every read, as before. How long the secret store remembers a key is not changed. The time a read may take, the checks on its result and the watch on the three files stay as they are.
- **In both cases.** Two reads after each other are answered by the same thread, and the settings are still read from the disk each time. After a changed file, a time-out or half a minute the next read starts a new thread. When the reader closes, its thread ends too.
- **Over-block.** None. Nothing is refused that was accepted before.
- **Under-block.** A key that is locked or removed in the key store of the system alone, without any file changing, is noticed after less than a minute instead of within seconds. When a key is changed together with the encrypted file, the change of the file ends the thread and the next read uses the new key. If the thread itself prints a warning, a program that is about to end can wait for the rest of its half minute.
- **Layer and authority.** The place that started and ended the thread for every read now keeps it. What the thread does, and how long a key is remembered, is decided where it was. It gets no new power. See docs/signal-vs-authority.md.
- **Interactions.** A changed file ends the thread and marks the settings as out of date, in this order, so the next read cannot use a remembered key. A read that is under way is not cut off by the end of the half minute; its thread ends right after it. A new thread is started only when the old one is gone, as before.
- **Multi-machine posture.** Machine-local by design: machine-local-justification: physical-credential-locality. The key and the settings read here belong to this computer.
- **External surfaces.** None to people. Each agent process holds one small idle thread, about 11 MB, for up to half a minute at a time.
- **Rollback.** Revert the commit. No migration or state repair.

### Constitution check

One run of the constitution check on 2026-12-29, on the whole text without the numbers of the test runs: 1 finding. It changed no line of the program.

- Judgment Within Floors, the half minute for which a thread is kept: the outer limit is given and not chosen by us. The owner of the key rules allows a thread to hold the key for one minute at most, on every system. The longest read takes 25 seconds, and it is not cut off, so 30 seconds stay below that minute. Reads come every few seconds; reads further apart than 30 seconds lose nothing, they start a new thread as every read did before.

### Seen before

- **Searched:** every place that starts this thread, every caller of the reader, and the place that remembers the key.
- **Found:** one place starts the thread; the memory of the key lives inside it and ended with it.
- **Differs:** no second memory for the key; the existing one can now take effect.

## Member: A helper program counts as idle only from the moment it was first seen idle

- **Harm:** the server can end large helper programs that nobody has used for a while. For each one it kept how long it had been idle and when it was last looked at. When a helper was busy, or its state unknown, at one look and idle at the next, the whole time between the two looks was counted as idle. With a limit of half an hour a helper could be picked at its very first idle look, although it had been in use shortly before.
- **Smallest change:** the server now keeps only since when a helper is idle. The first look that finds it idle sets that moment; a look that finds it busy or unknown removes it. The time of the last look is no longer kept.
- **Left out on purpose:** The limit, the setting that switches this on, the practice mode, the list of helpers that are never ended and the approval before one is ended stay as they are. Nothing is switched on by this change.

### Summary of the change

A helper seen busy or unknown at one look and idle at the next was credited with the whole time between the two. Only the moment since when it is idle is kept now: the first idle look sets it, busy or unknown removes it. Tier 1.

### Decision-point inventory

`since when is this helper idle` — invariant; basis: enumerable-domain; evidence: the state at this look (idle, busy or unknown) and the moment already kept decide it; there is no other input.

### Busy at one look, idle at the next

With a limit of 30 minutes a helper is busy or unknown at minute 0 and idle at minutes 31, 60 and 61. It is picked at minute 61 and not before. A helper that is idle from the start is picked at the first look after the limit, as before.

### 1. Over-block

None. A helper is picked later than before or at the same time, never earlier.

### 2. Under-block

A helper that is used only between two looks and is idle at both still counts as idle all the time, as before.

### 3. Level-of-abstraction fit

The part that keeps the idle time is corrected where it is. Whether a helper may be ended is still decided by the function that decided it before.

### 4. Signal and authority

No new authority. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is moved, and no model call is added.

### 5. Interactions

After a helper was picked, its time starts again, as before. A helper that is gone, or not idle, has no entry, so the list does not grow.

### 6. External surfaces

None to people. Where this feature is switched on, a helper stays a little longer after it was in use.

### 6b. Operator-surface quality

No operator surface.

### 6c. Delight the user

- Screenshots: no visible change — no screen changes; a helper program may stay a little longer

### 7. Multi-machine posture

Machine-local by design: machine-local-justification: hardware-bound-resource. The helper programs run on this computer.

### 8. Rollback cost

Revert the commit. No migration or state repair.

### Constitution check

One run of the constitution check on 2026-12-29, on the whole text without the numbers of the test runs: 1 finding. It changed no line of the program.

- Judgment Within Floors, the limit of half an hour: it is a setting and only an example here. This change neither sets nor alters it. It corrects how idle time is counted, so that whatever limit is set is really waited for.

### Conclusion

Only time in which a helper was really seen idle brings it closer to being ended.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. The change starts and repeats nothing. No registered class names this fault.

### Evidence pointers

tests/unit/mcp-idle-offload-sweep.test.ts.

### Seen before

- **Searched:** the part that keeps the idle time, the function that decides, and every place that uses them.
- **Found:** one place keeps the time; the function that decides takes it as it is given.
- **Differs:** no second clock; the existing one keeps one moment instead of a sum and a last look.

### Second-pass review

**Reviewer:** the non-author reviewer, who did not write the change

PASS for the code on 2026-12-29 by a session that did not write it, after one round. It also tried an interruption in the middle: idle, then busy or unknown, then idle again; the helper is picked only after a full limit from the second idle look. No line of the program changed after the reading.

Tier 1. Runtime files: src/monitoring/McpIdleOffloadSweep.ts. Test file: tests/unit/mcp-idle-offload-sweep.test.ts.

- **Harm removed.** The server can end large helper programs that nobody has used for a while. For each one it kept how long it had been idle and when it was last looked at. When a helper was busy, or its state unknown, at one look and idle at the next, the whole time between the two looks was counted as idle. With a limit of half an hour a helper could be picked at its very first idle look, although it had been in use shortly before.
- **Smallest change.** The server now keeps only since when a helper is idle. The first look that finds it idle sets that moment; a look that finds it busy or unknown removes it. The time of the last look is no longer kept.
- **Left out on purpose.** The limit, the setting that switches this on, the practice mode, the list of helpers that are never ended and the approval before one is ended stay as they are. Nothing is switched on by this change.
- **In both cases.** With a limit of 30 minutes a helper is busy or unknown at minute 0 and idle at minutes 31, 60 and 61. It is picked at minute 61 and not before. A helper that is idle from the start is picked at the first look after the limit, as before.
- **Over-block.** None. A helper is picked later than before or at the same time, never earlier.
- **Under-block.** A helper that is used only between two looks and is idle at both still counts as idle all the time, as before.
- **Layer and authority.** The part that keeps the idle time is corrected where it is. Whether a helper may be ended is still decided by the function that decided it before. It gets no new power. See docs/signal-vs-authority.md.
- **Interactions.** After a helper was picked, its time starts again, as before. A helper that is gone, or not idle, has no entry, so the list does not grow.
- **Multi-machine posture.** Machine-local by design: machine-local-justification: hardware-bound-resource. The helper programs run on this computer.
- **External surfaces.** None to people. Where this feature is switched on, a helper stays a little longer after it was in use.
- **Rollback.** Revert the commit. No migration or state repair.

### Constitution check

One run of the constitution check on 2026-12-29, on the whole text without the numbers of the test runs: 1 finding. It changed no line of the program.

- Judgment Within Floors, the limit of half an hour: it is a setting and only an example here. This change neither sets nor alters it. It corrects how idle time is counted, so that whatever limit is set is really waited for.

### Seen before

- **Searched:** the part that keeps the idle time, the function that decides, and every place that uses them.
- **Found:** one place keeps the time; the function that decides takes it as it is given.
- **Differs:** no second clock; the existing one keeps one moment instead of a sum and a last look.

## Member: A conversation that changes its login no longer takes its space twice

- **Harm:** When an agent uses several logins, a conversation can go on under another one. For that its record and its attachments are copied to the place of the new login. On a Mac every copy was written out in full. Long conversations have large records, so each move cost their whole size again, and a disk that is full stops everything on that computer.
- **Smallest change:** one asynchronous form of the copy the backups already use, one function for the plain files of a folder, and three places that call them. No setting, no clean-up, no new stored format.
- **Left out on purpose:** which record counts as the newest, when a copy is made at all, the rights of the files, the rule that a file already there is never touched, the search depth, and the way of copying on Linux and Windows.

### Summary of the change

cloneLargeFile.ts gets an asynchronous clone for one large file and a function for the plain files of one folder. claudeResumeTranscript.ts uses both. SessionRefresh.ts uses the existing synchronous form.

### Decision-point inventory

Is the file large enough for a clone, is this a Mac, is the name taken: three facts read from the system. No judgment is made.

### 1. Over-block

Nothing is refused. The change only decides how a copy is made.

### 2. Under-block

A folder with one file that cannot be read makes its call fail, and that part of the folder is copied in full. That costs space, never a file. On a disk whose format knows no clones every copy is a full one, as before.

### 3. Level-of-abstraction fit

Simplest sound route: the copy itself is changed, at the places where records are copied. A later clean-up would only take away what need not have been written.

### Framework generality

The record of a Claude conversation. Records of other programs are not copied by this code and stay as they are.

### 4. Signal and authority

No new authority. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No model call is added.

### 5. Interactions

The backups use the same file and their function is not touched. Everything that judges a record by its time sees the time of the copy, as before. A move under way at the same time for the same record works with its own temporary names.

### 6. External surfaces

None. Nobody reads anything new.

### 7. Multi-machine posture

Every machine copies on its own disk. Nothing is sent between machines.

### 8. Rollback cost

Revert the commit. Files that were cloned are ordinary files and stay as they are.

### Conclusion

The same files with the same content and rights stand at the same places, and on a Mac they no longer take their space twice. To be looked at after the installation: a conversation that changed its login shares its blocks with the record it came from.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. Each call ends with the file in place and its temporary folder gone. Nothing runs on.

### Evidence pointers

tests/unit/claude-resume-transcript.test.ts. To be looked at after the installation: a conversation that changed its login shares its blocks with the record it came from.

### Seen before

- **Searched:** every copy of a conversation record or attachment in the source, and the helper the backups use for large files.
- **Found:** the helper that asks the Mac for a clone of a large file and makes a full copy when that fails. It holds up the server while it works.
- **Used again:** its limit of eight mebibytes, its temporary name and its full copy as the way out. The older synchronous place calls it as it is.
- **Differs:** the moves run while the server serves others, therefore the clone is made by a program beside it. Attachments are many small files, therefore one call takes a whole folder.
- **Honest limit:** copies made before this change stay as large as they are.

### Constitution check

One completed run on the record on 29 December 2026 at 18:20 Pacific, 113 standards, 4 possible points, all answered here:

- **Records below eight mebibytes are copied in full (Judgment Within Floors):** the limit is the one the backups already use, one number in one place. It is a question of cost, not of safety: a clone starts a program, and below the limit a full copy is quick and small. Nearly all the space of the records that were measured before this change lies above it. The small files of attachment folders have no limit, because one call takes a whole folder.
- **The look at shared blocks comes after the installation (No Deferrals):** the look is entered with its owner and its day, two days after the installation, in the list of planned looks of the builder. The change does not depend on it: if a disk knows no clones, the copy is a full one as before.
- **The trial used the copy program alone (Bug-Fix Evidence Bar):** the cases go through the function that places a record under another login, and hold which files it asks to be cloned, and that content, time, rights and names are right. There a stand-in takes the part of the copy program. The real program was tried apart, in the same order of steps, and its clones took no space of their own. Together they cover the path; a real move of a login is the look above.
- **Whose logins may receive a conversation (An Instar Agent Always Serves a Team):** the change does not decide that. The move, its source and its target are chosen by the same code as before, among the logins of this agent on this computer. The files stay readable by their owner only.

### Second-pass review

**Reviewer:** Disk Steward, a session that did not write the change, on 29 December 2026.

**Verdict:** PASS on the code

1. Both heads were read in full. They differ only in the three source files; the tests are the same.
2. The reader tried the way of the change with the real copy program on a Mac: six files in one call into a folder of their own, a link into place, the folder away. The files took no space of their own, and after one more line only the changed blocks did. A link onto a name that is taken was refused.
3. The function the backups use is not touched.
4. Known and accepted: if the computer goes off between the clone and the link, a folder with an unfinished name stays. It holds clones and so takes next to no space while the originals stand.
5. Known and accepted: one unreadable file sends its part of the folder to the full copy. That costs space, never a file.
6. At the wish of the reader two more test files that replace the program starter stand in the list, because the helper now takes one more function from there.
7. The reader ran no tests. The test runs are listed apart.

Tier 1. Runtime file: src/core/cloneLargeFile.ts, src/core/claudeResumeTranscript.ts, src/core/SessionRefresh.ts. Test file: tests/unit/claude-resume-transcript.test.ts.

- **Harm removed.** When an agent uses several logins, a conversation can go on under another one. For that its record and its attachments are copied to the place of the new login. On a Mac every copy was written out in full. Long conversations have large records, so each move cost their whole size again, and a disk that is full stops everything on that computer.
- **Smallest change.** One asynchronous form of the copy the backups already use, one function for the plain files of a folder, and three places that call them. No setting, no clean-up, no new stored format.
- **Left out on purpose.** Which record counts as the newest, when a copy is made at all, the rights of the files, the rule that a file already there is never touched, the search depth, and the way of copying on Linux and Windows.
- **Over-block and under-block.** Nothing is refused.
- **Failure.** If the clone fails or takes longer than thirty seconds, the full copy is made. If the computer goes off between the clone and the link, a folder with a name beginning with .clone- stays beside the record. No conversation reads it and it takes next to no space while the originals stand.
- **Does the server wait?** The move waits for the copy as before, and a clone is quicker than a full one. The server goes on serving others meanwhile; only the older synchronous function, which nothing in the program calls any more, waits itself.
- **Layer and authority.** No new authority. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Every machine copies on its own disk. Nothing is sent between machines.
- **External surfaces.** None. Nobody reads anything new.
- **Rollback.** Revert the commit. Files that were cloned are ordinary files and stay as they are.
- LIVE: on with the installation

### Seen before

- **Searched:** every copy of a conversation record or attachment in the source, and the helper the backups use for large files.
- **Found:** the helper that asks the Mac for a clone of a large file and makes a full copy when that fails. It holds up the server while it works.
- **Used again:** its limit of eight mebibytes, its temporary name and its full copy as the way out. The older synchronous place calls it as it is.
- **Differs:** the moves run while the server serves others, therefore the clone is made by a program beside it. Attachments are many small files, therefore one call takes a whole folder.
- **Honest limit:** copies made before this change stay as large as they are.

### Constitution check

One completed run on the record on 29 December 2026 at 18:20 Pacific, 113 standards, 4 possible points, all answered here:

- **Records below eight mebibytes are copied in full (Judgment Within Floors):** the limit is the one the backups already use, one number in one place. It is a question of cost, not of safety: a clone starts a program, and below the limit a full copy is quick and small. Nearly all the space of the records that were measured before this change lies above it. The small files of attachment folders have no limit, because one call takes a whole folder.
- **The look at shared blocks comes after the installation (No Deferrals):** the look is entered with its owner and its day, two days after the installation, in the list of planned looks of the builder. The change does not depend on it: if a disk knows no clones, the copy is a full one as before.
- **The trial used the copy program alone (Bug-Fix Evidence Bar):** the cases go through the function that places a record under another login, and hold which files it asks to be cloned, and that content, time, rights and names are right. There a stand-in takes the part of the copy program. The real program was tried apart, in the same order of steps, and its clones took no space of their own. Together they cover the path; a real move of a login is the look above.
- **Whose logins may receive a conversation (An Instar Agent Always Serves a Team):** the change does not decide that. The move, its source and its target are chosen by the same code as before, among the logins of this agent on this computer. The files stay readable by their owner only.

### Framework generality

The record of a Claude conversation. Records of other programs are not copied by this code and stay as they are.
