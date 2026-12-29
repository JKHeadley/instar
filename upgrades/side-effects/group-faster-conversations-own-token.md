# Side-Effects Review — Group: faster history and photos in conversations, and an own token for a named account

**Version / slug:** `group-faster-conversations-own-token`

**Change class:** correction — corrects: observed: in December 2026 repeated reads of unchanged records and repeated scans of folders delayed the recovery of a conversation. S1788 and S2328 are capabilities, ladder not applicable: the first acts only for a named account, the second shows the same photos faster — surface: the notes an agent gathers when it returns to a conversation, the photos in a conversation on the web page, and which sign-in a new Claude session starts with

1. **Harm, one per member:** (1) Each request for the history of a conversation opened and decoded every matching record again. Writing a recovery copy also checked the age of every older copy each time. Together the two reads held up the running server for at least 26 seconds an hour, measured on 28 December 2026 over two hours. (2) A Claude session starts with the stored sign-in of its account. That sign-in ends after a while, and until a person signs in again the agent cannot use the account, also when it still has room. (3) A conversation loads every photo in full size, although it is shown small. A photo from a phone has several megabytes, so on a slow connection the places stay empty for a long time and the messages wait behind them.
2. **Smallest change:** (1) The server still lists the folder on each request. A small file that has not changed is copied from memory. Old recovery copies are looked for at most once an hour in each folder. LIVE: the existing settings of the context layers decide which conversations use this reader. (2) An entry in the setup can say that the sessions of an account start with its own long-lived token. If that token cannot be used, only the stored sign-in of the same account steps in. LIVE: off until an account is named. (3) The page asks for a small copy, at most 800 pixels long, and for the photo itself on a tap. The computer makes the copy once, with the program macOS already has, and keeps it. LIVE: on with the installation.
3. **Left out:** (1) The same records stay available to the same readers. A file that was added, removed or changed is seen at the next request. (2) Nothing changes for an account without this entry. Nothing is signed in, bought or accepted by itself, and no stored sign-in is ended. (3) No outside service and no new package. Moving pictures, videos and files come as before. On Linux and Windows the photo itself comes. The iPhone and Mac apps follow with versions of their own.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| The history of a conversation is not opened again when nothing changed | group-faster-conversations-own-token.md | upgrades/side-effects/faster-conversations-own-token.eli16.md |
| A named Claude account can start its sessions with its own long-lived token | group-faster-conversations-own-token.md | upgrades/side-effects/faster-conversations-own-token.eli16.md |
| A conversation with photos opens fast | group-faster-conversations-own-token.md | upgrades/side-effects/faster-conversations-own-token.eli16.md |

The members share no file. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** two make a conversation open sooner, and one lets a named account go on working when its normal sign-in has ended, and they are independent. One test run serves them, and each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; no member reads what another one writes.
- **Which setting removes it?** For the history of a conversation a revert does. The own token is off until an entry of subscriptionPool.setupTokens says startsSessions; taking the word out ends it. For the small copies a revert does.

## Side-effects questions

1. **Over-block:** The first read after a restart can take longer than before; only repeated reads become faster. An account rests when its token and its stored sign-in both fail. A reader waits at most three seconds for a small copy; then the photo itself comes.
2. **Under-block:** Files above 16 KiB are read normally each time, and a very large set of records can push others out of memory before the next request. A conversation that moves to a machine without the entry starts there with the stored sign-in, as before. A photo from Slack that another computer holds still comes in full size.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** Each reader sees the same records as before. None is added. The token comes from the encrypted vault by its exact name and never reaches an argument or a log. A small copy follows the rights of its photo. See docs/signal-vs-authority.md.
5. **Interactions:** none between the members; they share no file. A restart empties the memory, so the next request reads the files again. If a token is missing, refused or cannot be looked up, the stored sign-in of the same account is used, never a configured key. If no small copy can be made, the photo itself comes, as before.
6. **External surfaces:** None: no page, message or setting changes; One optional word, `startsSessions`, in an entry of `subscriptionPool.setupTokens`; `GET /mobile/media` knows the word `preview=1` and then answers with the header `X-Instar-Media-Variant: preview`; a photo in a conversation can be tapped.
7. **Multi-machine posture:** Each store keeps its own records in memory on its own machine; nothing new is copied between machines. The entry stands in the setup of one machine and the token in the vault of that machine. Each computer makes and keeps its own small copies; none is sent to another one.
8. **Rollback cost:** revert the commit, or one member's files. Nothing is stored, so nothing is left over. The next start takes the stored sign-in; a running session keeps the one it started with. The photos come in full size again; the folder with the small copies is removed with the change, and nothing refers to it.

## Framework generality

All engines that use the shared context layers follow the same file checks. Claude sessions only; the other engines have their own sign-in and are not changed. A person looks at photos the same way with every engine; no session takes part.

## Self-action

unbounded-self-action: no timer or job is added.

## Tests

- The history of a conversation, joined with main: on 28 December 2026, without the repair but with the new tests, exactly the four planned cases of 73 fail. With it, on 29 December 2026, all 378 cases of the 28 named files pass, none skipped.
- The own token, joined with main, on 29 December 2026: without the repair but with the new tests exactly the 29 planned cases of 155 fail. With it all 2622 cases of the 189 named files pass, none skipped.
- The small copies, joined with main, on 29 December 2026: without the repair but with the new tests exactly the nine planned cases of 178 fail. With it all 3940 cases of the 218 named files pass, none skipped.

## 6b. Operator-surface quality

No page changes for this part. No page changes for this part. A photo in a conversation can be tapped; everything else looks as before.

## 6c. Delight the user

A long conversation with photos opens without a wait.

The pictures come from a real browser with invented content.

An invented conversation with a photo, 390 points wide:

- Before: upgrades/side-effects/shots/a-chat-with-photos-opens-fast/before-1-chat-390.png
- After: upgrades/side-effects/shots/a-chat-with-photos-opens-fast/after-1-chat-390.png

The same conversation, 1280 points wide:

- Before: upgrades/side-effects/shots/a-chat-with-photos-opens-fast/before-1-chat-1280.png
- After: upgrades/side-effects/shots/a-chat-with-photos-opens-fast/after-1-chat-1280.png

After a tap on the photo, 390 points wide:

- Before: upgrades/side-effects/shots/a-chat-with-photos-opens-fast/before-2-tapped-390.png
- After: upgrades/side-effects/shots/a-chat-with-photos-opens-fast/after-2-tapped-390.png

After a tap on the photo, 1280 points wide:

- Before: upgrades/side-effects/shots/a-chat-with-photos-opens-fast/before-2-tapped-1280.png
- After: upgrades/side-effects/shots/a-chat-with-photos-opens-fast/after-2-tapped-1280.png

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop, timer or retry. No loop and no timer; the look for old copies happens only when a copy is written. No loop. After a refusal the token is asked one second time and then rests until the vault holds another one; a missing answer is asked again at the next reading. No loop. A photo the program cannot read is not tried again until a restart; one that took too long is tried again after a minute.

## Seen before

- **Searched:** see each member's section, by its author (2026-12-26 or 2026-12-27).
- **Found:** see each member's section.
- **Differs:** The records were unchanged, and yet they were opened anew for each request. The long-lived token of an account was known already; no session could start with it. The photos were already shown small, but each was loaded whole.

## Constitution check

Checked for each change between 26 and 28 December 2026 (one run for the history of a conversation; one run for the own token; one run for the small copies), every run completed; every point is answered in the member's record: One completed run for the history of a conversation with three questions; all are answered in its record, One completed run for the own token on 27 December 2026 with six points; all are answered in its record, One completed run for the small copies on 28 December 2026 with five points; all are answered in its record.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

**Pictures reviewed (One Decision Card, who did not build the change), each one opened:** upgrades/side-effects/shots/a-chat-with-photos-opens-fast/before-1-chat-390.png, upgrades/side-effects/shots/a-chat-with-photos-opens-fast/after-1-chat-390.png, upgrades/side-effects/shots/a-chat-with-photos-opens-fast/before-1-chat-1280.png, upgrades/side-effects/shots/a-chat-with-photos-opens-fast/after-1-chat-1280.png, upgrades/side-effects/shots/a-chat-with-photos-opens-fast/before-2-tapped-390.png, upgrades/side-effects/shots/a-chat-with-photos-opens-fast/after-2-tapped-390.png, upgrades/side-effects/shots/a-chat-with-photos-opens-fast/before-2-tapped-1280.png, upgrades/side-effects/shots/a-chat-with-photos-opens-fast/after-2-tapped-1280.png. The conversation looks the same before and after; only the size of what is loaded differs. Before, a tap on the photo did nothing. Now it opens the photo itself in a sheet with its name and a button to close it.

## Member: The history of a conversation is not opened again when nothing changed

- **Harm:** Each request for conversation history reopened and decoded every matching record. Writing a recovery copy also checked the age of every older copy each time.
- **Smallest change:** The server still lists the folder on each request. For a small file that has not changed it copies the record already in memory. It looks for old recovery copies at most once an hour in each folder while the clock moves forward.
- **Left out on purpose:** The same conversations and records remain available to the same readers. Another request sees files added or removed since the previous one. A changed file is read again.

### Summary of the change

The server still lists the folder on each request. For a small file that has not changed it copies the record already in memory. It looks for old recovery copies at most once an hour in each folder while the clock moves forward.

### Decision-point inventory

- The same conversations and records remain available to the same readers. Another request sees files added or removed since the previous one. A changed file is read again.
- Recovery copies over seven days old are removed at the next eligible sweep when a packet is written. A copy exactly seven days old stays. Restarting clears the in-memory records and the time of the last sweep.

### 1. Over-block

Each store budgets 32 MiB of input, charging at least 1 KiB per record. Files above 16 KiB are read normally. The decoded copies can take more memory. A synthetic map of 16,384 invented records of 2,048 bytes each used 39.60 MiB of additional heap after garbage collection on Node 24.14.1. This measures the retained map only. Larger working sets may displace records before the next request.

### 2. Under-block

The key includes the absolute path. The file stamp includes device, file number, size and both modification and change times in nanoseconds. A failed read discards the previous copy. A write or removal evicts it.

### 3. Level-of-abstraction fit

Simplest sound route: Reuse records at the existing file reader and keep cleanup at the point that writes a recovery copy.

### Framework generality

All session engines using the shared context layers follow the same file checks.

### 4. Signal and authority

The existing reader chooses the folder. Reuse stays within that store and the full path of the record. No permission or delivery decision changes. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The same conversations and records remain available to the same readers. Another request sees files added or removed since the previous one. A changed file is read again.

### 6. External surfaces

Your agent can pick up a long conversation with fewer repeated reads. You do not need to change any settings.

### 7. Multi-machine posture

Each store keeps its own records in memory on its own machine. Nothing new is copied between machines.

### 8. Rollback cost

Revert the commit. No migration or state repair.

### Conclusion

The records on disk remain authoritative. Recovery copies over seven days old are removed at the next eligible sweep when a packet is written. A copy exactly seven days old stays. Restarting clears the in-memory records and the time of the last sweep. The checks count file reads over two listings of 678 records and verify the cleanup boundary in separate folders. They do not measure the change in live response time.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. This adds no new trigger. The eviction loop removes one stored record per step and only admits a record that fits the budget.

### Evidence pointers

tests/unit/context-layer-standing-packet.test.ts and tests/unit/context-layer-store.test.ts. The checks count file reads over two listings of 678 records and verify the cleanup boundary in separate folders. They do not measure the change in live response time.

### Seen before

Each request for conversation history reopened and decoded every matching record. Writing a recovery copy also checked the age of every older copy each time.

### Constitution check

The review checked 113 standards and raised three questions.

The seven-day rule is unchanged. The one-hour interval limits repeated directory scans during active writes. This is a cleanup cost tradeoff. A file can stay longer when no recovery copy is being written. The first write after restart checks again.

The cache budget counts input bytes. The reader reported that the eligible records in the measured workload charged 26.7 MiB. A 32 MiB allowance covers that sample. Charging at least 1 KiB also limits the number of entries to 32,768. The 16 KiB cutoff keeps a few large files from displacing smaller records. A larger file still opens normally. These settings can lose the benefit on a larger workload. The heap measurement above includes the decoded copies.

In a local timing probe with the two listing methods and 678 invented files of 2,048 bytes each, the first call took 29.7 ms before and 143.2 ms after the change. For eleven repeated pairs with the order alternating, the median fell from 70.6 to 7.6 ms. The old readings ranged from 14.9 to 242.5 ms. The busy machine and this single sample limit the comparison. This is evidence for repeated listings only. The first read can cost more. Compare live listing time and recovery scans after installation before drawing a conclusion about overall delays.

### Second-pass review

**Reviewer:** Context Budget and Small Failures

**Verdict:** Both readers passed the second revision of the code.

The first design kept only 256 records. A long listing could displace them all before the next request. The revised limit measures the size of the input and accounts for small records too. The reviewers checked the accounting on reuse, eviction, failed reads, writes and removals. A separate measurement using invented records describes the cost in memory.

Tier 1. Runtime file: src/monitoring/contextLayers/LayerStore.ts and src/monitoring/contextLayers/standingPacket.ts. Test file: tests/unit/context-layer-standing-packet.test.ts and tests/unit/context-layer-store.test.ts.

- **Harm removed.** Each request for conversation history reopened and decoded every matching record. Writing a recovery copy also checked the age of every older copy each time.
- **Smallest change.** The server still lists the folder on each request. For a small file that has not changed it copies the record already in memory. It looks for old recovery copies at most once an hour in each folder while the clock moves forward.
- **Left out on purpose.** The same conversations and records remain available to the same readers. Another request sees files added or removed since the previous one. A changed file is read again.
- **Over-block and under-block.** Each store budgets 32 MiB of input, charging at least 1 KiB per record. Files above 16 KiB are read normally. The decoded copies can take more memory. A synthetic map of 16,384 invented records of 2,048 bytes each used 39.60 MiB of additional heap after garbage collection on Node 24.14.1. This measures the retained map only. Larger working sets may displace records before the next request.
- **Failure.** Recovery copies over seven days old are removed at the next eligible sweep when a packet is written. A copy exactly seven days old stays. Restarting clears the in-memory records and the time of the last sweep.
- **Does the server wait?** Recovery copies over seven days old are removed at the next eligible sweep when a packet is written. A copy exactly seven days old stays. Restarting clears the in-memory records and the time of the last sweep.
- **Layer and authority.** The existing reader chooses the folder. Reuse stays within that store and the full path of the record. No permission or delivery decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each store keeps its own records in memory on its own machine. Nothing new is copied between machines.
- **External surfaces.** Your agent can pick up a long conversation with fewer repeated reads. You do not need to change any settings.
- **Rollback.** Revert the commit. No migration or state repair.
- LIVE: The existing context layer settings still decide which conversations use this reader.

### Seen before

Each request for conversation history reopened and decoded every matching record. Writing a recovery copy also checked the age of every older copy each time.

### Constitution check

The review checked 113 standards and raised three questions.

The seven-day rule is unchanged. The one-hour interval limits repeated directory scans during active writes. This is a cleanup cost tradeoff. A file can stay longer when no recovery copy is being written. The first write after restart checks again.

The cache budget counts input bytes. The reader reported that the eligible records in the measured workload charged 26.7 MiB. A 32 MiB allowance covers that sample. Charging at least 1 KiB also limits the number of entries to 32,768. The 16 KiB cutoff keeps a few large files from displacing smaller records. A larger file still opens normally. These settings can lose the benefit on a larger workload. The heap measurement above includes the decoded copies.

In a local timing probe with the two listing methods and 678 invented files of 2,048 bytes each, the first call took 29.7 ms before and 143.2 ms after the change. For eleven repeated pairs with the order alternating, the median fell from 70.6 to 7.6 ms. The old readings ranged from 14.9 to 242.5 ms. The busy machine and this single sample limit the comparison. This is evidence for repeated listings only. The first read can cost more. Compare live listing time and recovery scans after installation before drawing a conclusion about overall delays.

### Framework generality

All session engines using the shared context layers follow the same file checks.

## Member: A named Claude account can start its sessions with its own long-lived token

- **Harm:** A Claude session starts with the stored sign-in of its account. That sign-in ends after a while, and a person has to sign in again. Until then the agent cannot use the account, also when the account still has room. Claude Code knows a second kind of token for each account that is valid for much longer, but no session could start with it.
- **Smallest change:** An entry in the setup can say that the sessions of an account start with its own token. One function decides how a session signs in and what its record says. If the token cannot be used, only the stored sign-in of the same account steps in.
- **Left out on purpose:** Nothing changes for an account without this entry. Sessions with a changed address or a sign-in chosen by hand start as before. Nothing is signed in, bought or accepted by itself, and no stored sign-in is ended.

### Summary of the change

A new Claude session of a named account starts with the long-lived token of this account. If that cannot be used, only the stored sign-in of the same account steps in.

### Decision-point inventory

Which sign-in may step in when the token fails? Only the stored one of the same account. A configured key belongs to somebody else and may cost money, so it never does.

### 1. Over-block

An account whose token is refused for a short time starts with its stored sign-in until the agent restarts or the vault holds another token.

### 2. Under-block

The token can be read inside the session that was started with it and by the programs that session starts, as the stored sign-in can today. Whether a token still works is known only after its first answer since the start of the server.

### 3. Level-of-abstraction fit

Simplest sound route: One function in the part that starts sessions decides the sign-in and the record together, so they cannot differ. The question whether an account can be used stays with the poller.

### Framework generality

Claude sessions only. The other frameworks have their own sign-in and are not changed.

### 4. Signal and authority

No new authority. The token comes from the encrypted vault by its exact name and reaches the session through the private start file, never through an argument or a log. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made by a model. When the stored sign-in of a named account is refused and its token has not answered yet, the small call that reads its level is made once more.

### 5. Interactions

The recovery of a session at the sign-in page asks the token first when the session started with it. The check of a configured key leaves such a session alone and does not tell anybody about a key that the session does not use. The switch of moved sign-ins is not touched.

### 6. External surfaces

None is changed.

### 7. Multi-machine posture

The entry stands in the setup of one machine and the token in the vault of that machine. A conversation that moves to a machine without the entry starts there with the stored sign-in, as before.

### 8. Rollback cost

Take the word out of the entry, or revert the change: the next start of a session takes the stored sign-in. A session that is running keeps the sign-in it started with. A running session that already took the stored sign-in in place of the token is treated as before from that moment on.

### Conclusion

The tests show that a session of a named account starts with its own token and falls back only to its own stored sign-in. That a real account goes on after its sign-in ended is shown by the look after the installation. To be looked at after the installation, one account first: a new session of it works, its record names the own token, and its use counts for the right account. Then the others.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. A refused token is remembered until the vault holds another one or the server restarts. An account comes back by itself when its token answers.

### Evidence pointers

tests/unit/account-setup-token.test.ts, tests/unit/ClaudeKeyHealth.test.ts, tests/unit/ProjectRoundExecution.test.ts, tests/unit/credential-env-token-gate.test.ts, tests/integration/subscription-pin-sessions.test.ts, tests/integration/stale-process-login-expired.test.ts, tests/e2e/stale-process-login-expired-alive.test.ts, tests/unit/claude-spawn-auth-class.test.ts. To be looked at after the installation, one account first: a new session of it works, its record names the own token, and its use counts for the right account. Then the others.

### Seen before

- **Searched:** every start of a Claude session, every reader of the word in the session record that says how it signed in, every handler of a session that stands at the sign-in page, and the tests of all of these.
- **Found:** three starts and the project round wrote the same lines each for itself. They now ask one function.
- **Found in review:** the check of a configured key judged every session at the sign-in page, also one that does not use this key. It now leaves such a session to the recovery of its account.
- **Left as it is on purpose:** the switch of a moved sign-in still counts only sessions that started with a configured key, so one entry does not switch it off for the other accounts.

### Constitution check

The check was run on this record on 27 December 2026, against 113 standards. The run named six points; all are answered here.

- **Maturation path.** Kept. The ladder leads a judgment from watching to acting. Here nothing is judged: a person names one account in the setup, and only that account's new sessions start in the other way. It is tried with one account first, and taking the entry out leads back at once.
- **Multi-machine.** Right as a limit, and named above. The token lies in the vault of each machine and the entry stands beside it, so that no machine uses a token it was not told to use. A conversation that moves to a machine without the entry starts there as before.
- **Judgment within floors, a refused token.** Kept. A clear refusal means that the token was taken back or has ended; it does not get well by itself. It is forgotten as soon as the vault holds another token. A missing answer is not a refusal and is asked again at the next reading.
- **Judgment within floors, one second try.** Kept. It is there for a refusal only, so that one wrong answer does not rest an account. An outage without an answer never counts as a refusal and needs no retry rule.
- **No deferrals.** The look needs a real session with a real account on the installed server, which no test may use. It is a task with a date and an owner outside this change.
- **No claim of done without evidence.** Right, and changed: the conclusion now says what the tests show and what the look has to show.

### Second-pass review

**Reviewer:** Ladder Operations, a session that did not write the change, read the whole code and then every later difference on 27 December 2026.

**Verdict:** CODE PASS on 27 December 2026 on head 65cc87ccbee0b389dd8db35a2655a5452720403f, and it holds for 163b5efc72ef4e2eba75b1e999e76de42e706791: the same lines on the main of 28 December 2026, only one test line differs

1. The recovery of a session at the sign-in page tested the stored sign-in, although the session had started with its own token. Repaired: the token is asked first. Three cases show the token good, refused and without an answer.
2. The check of a configured key would have taken such a session for one of its own. Repaired: it leaves the session to the recovery of its account, also in the list of stuck sessions.
3. The project round removed every sign-in variable after a session's sign-in had been chosen. Repaired: the token is set after that.
4. The red run ends in "is not a function" where the function comes only with the repair. The reader accepted the two wordings.
5. After that reading the change was carried onto the present base as a96252b7025a243bc02e33c187073f0f5095036f. Compared by program with 163b5efc, one line of one test differs: it no longer waits a fixed twentieth part of a second and goes on as soon as the stand-ins have answered. The product code is the same line by line.
6. In a joined run one older test was red: it counted the old wording of the three places where the configured key was handed to a session. They are now one function. The case now checks that this function knows the key and that every start in the session manager passes on what it returned. It is red without the change, and red when one start loses its sign-in. The present head 4ed528ffffcde3dec1e43fa86dfb2d5432df7b15 carries the same own lines onto release 1.3.2982, compared by program; against a96252b7 only this one test file differs. Every other test that reads the text of the session manager ran as well.

Tier 1. Runtime file: src/core/accountSetupToken.ts, src/core/SessionManager.ts, src/core/QuotaPoller.ts, src/core/ClaudeKeyHealth.ts, src/core/CredentialEnvTokenGate.ts, src/core/types.ts, src/commands/server.ts. Test file: tests/unit/account-setup-token.test.ts, tests/unit/ClaudeKeyHealth.test.ts, tests/unit/ProjectRoundExecution.test.ts, tests/unit/credential-env-token-gate.test.ts, tests/integration/subscription-pin-sessions.test.ts, tests/integration/stale-process-login-expired.test.ts, tests/e2e/stale-process-login-expired-alive.test.ts, tests/unit/claude-spawn-auth-class.test.ts.

- **Harm removed.** A Claude session starts with the stored sign-in of its account. That sign-in ends after a while, and a person has to sign in again. Until then the agent cannot use the account, also when the account still has room. Claude Code knows a second kind of token for each account that is valid for much longer, but no session could start with it.
- **Smallest change.** An entry in the setup can say that the sessions of an account start with its own token. One function decides how a session signs in and what its record says. If the token cannot be used, only the stored sign-in of the same account steps in.
- **Left out on purpose.** Nothing changes for an account without this entry. Sessions with a changed address or a sign-in chosen by hand start as before. Nothing is signed in, bought or accepted by itself, and no stored sign-in is ended.
- **Over-block and under-block.** A session is refused nothing. An account rests when its token and its stored sign-in both fail.
- **Failure.** A token that is missing, refused or cannot be looked up: the stored sign-in of the same account is used, never a configured key. If that has ended too, the account is marked as signed out, as before.
- **Does the server wait?** No. The start reads one entry of the vault. A session at the sign-in page may wait for one small call, for as long as it waits for the stored sign-in today.
- **Layer and authority.** No new authority. The token comes from the encrypted vault by its exact name and reaches the session through the private start file, never through an argument or a log. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The entry stands in the setup of one machine and the token in the vault of that machine. A conversation that moves to a machine without the entry starts there with the stored sign-in, as before.
- **External surfaces.** None is changed.
- **Rollback.** Take the word out of the entry, or revert the change: the next start of a session takes the stored sign-in. A session that is running keeps the sign-in it started with. A running session that already took the stored sign-in in place of the token is treated as before from that moment on.
- LIVE: on with the installation

### Seen before

- **Searched:** every start of a Claude session, every reader of the word in the session record that says how it signed in, every handler of a session that stands at the sign-in page, and the tests of all of these.
- **Found:** three starts and the project round wrote the same lines each for itself. They now ask one function.
- **Found in review:** the check of a configured key judged every session at the sign-in page, also one that does not use this key. It now leaves such a session to the recovery of its account.
- **Left as it is on purpose:** the switch of a moved sign-in still counts only sessions that started with a configured key, so one entry does not switch it off for the other accounts.

### Constitution check

The check was run on this record on 27 December 2026, against 113 standards. The run named six points; all are answered here.

- **Maturation path.** Kept. The ladder leads a judgment from watching to acting. Here nothing is judged: a person names one account in the setup, and only that account's new sessions start in the other way. It is tried with one account first, and taking the entry out leads back at once.
- **Multi-machine.** Right as a limit, and named above. The token lies in the vault of each machine and the entry stands beside it, so that no machine uses a token it was not told to use. A conversation that moves to a machine without the entry starts there as before.
- **Judgment within floors, a refused token.** Kept. A clear refusal means that the token was taken back or has ended; it does not get well by itself. It is forgotten as soon as the vault holds another token. A missing answer is not a refusal and is asked again at the next reading.
- **Judgment within floors, one second try.** Kept. It is there for a refusal only, so that one wrong answer does not rest an account. An outage without an answer never counts as a refusal and needs no retry rule.
- **No deferrals.** The look needs a real session with a real account on the installed server, which no test may use. It is a task with a date and an owner outside this change.
- **No claim of done without evidence.** Right, and changed: the conclusion now says what the tests show and what the look has to show.

### Framework generality

Claude sessions only. The other frameworks have their own sign-in and are not changed.

## Member: A conversation with photos opens fast

- **Harm:** A conversation loads every photo in full size, also when it is shown only as wide as a hand. A photo from a phone is several megabytes. On a slow connection a conversation with a few photos stays full of empty places for a long time, and the messages the reader wants to see wait behind them.
- **Smallest change:** The way a photo is loaded gets one more word: preview. With it the server sends a small copy, at most 800 pixels long. The computer makes it with the program macOS already has for this, once per photo, and keeps it as a cache. The web page asks for the small copy in the conversation, and for the photo itself on a tap.
- **Left out on purpose:** No outside service and no new package. Nothing is made before somebody looks at a photo. Moving pictures, videos and files come as before. A photo from Slack that another computer holds comes whole, as before. On Linux and Windows there is no such program, so the photo itself comes there. The iPhone and Mac apps ask for small copies with a version of their own.

### Summary of the change

AppMediaPreviews makes small JPEG copies with the image program of macOS, one at a time and at low priority, in app-media/previews. The download route asks for one after all checks of the photo itself, and checks again after the wait. The web page shows the small copy and loads the photo itself on a tap, before the small ones that still wait.

### Decision-point inventory

Can somebody get a small copy of a photo they may not see? No. The question for it stands behind every check of the photo itself, and the checks are made once more after the wait. Can it fill the disk? There are at most two thousand small copies, together about 150 megabytes, the oldest go first, and with a nearly full disk no new one is made. Why 800 pixels? On the web page a photo in a conversation is at most 360 points high, which is 720 pixels on a sharp screen; the photo itself is one tap away. Why one at a time? One takes about a tenth of a second, and the same computer also answers everybody else. What if two people ask at the same moment? They wait for the same copy. Can a removed photo live on as a small copy? No. It goes in the same step, and a copy that is just being made is not kept once the photo is gone.

### 1. Over-block

None. Nothing is refused that was not refused before.

### 2. Under-block

A photo on Linux and Windows still comes in full size, and so does one from Slack that another computer holds.

### 3. Level-of-abstraction fit

Simplest sound route: Beside the store that keeps the files, and in the one route that sends them.

### Framework generality

It holds for every session program alike: this is how a person looks at photos, no session takes part.

### 4. Signal and authority

None is added. A small copy follows the rights of its photo. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The removal of files takes the small copies along. Copies of files on other computers, the count of stored bytes and the backup of files know nothing of small copies, because each one can be made again.

### 6. External surfaces

GET /mobile/media with `preview=1` may answer with a JPEG and the header `X-Instar-Media-Variant: preview`, and `X-Instar-Media-Sha256` names the bytes that were sent. Without that header it is the photo itself, so an older server and an older page work with a newer one. A photo in a conversation on the web page can be tapped.

### 6b. Operator-surface quality

In a conversation each photo is a button now: a tap opens the picture itself in a sheet over the conversation, and the cross closes it. Nothing is sent and nothing is decided there. Agent proposes, operator approves: this change asks for no approval and touches none.

### 6c. Delight the user

A conversation with photos shows them almost at once, and a tap shows a photo in full.

1. Clear visual hierarchy: in the sheet stands the name of the photo, below it the photo and nothing else.
2. One obvious next action: tap the photo to see it, tap the cross to go back to the same place.
3. Calm spacing and type: the conversation looks exactly as before; the sheet is the one all pages use.
4. No internal ids or raw formatting: the sheet carries the name the photo was sent with.
5. On a phone the sheet fills the width, the cross is 44 pixels wide and high, and nothing runs over the edge.

The pictures show an invented conversation with a drawn picture.

The conversation itself, nothing tapped. Phone

- Before: upgrades/side-effects/shots/a-chat-with-photos-opens-fast/before-1-chat-390.png

![Before: The conversation itself, nothing tapped. Phone](shots/a-chat-with-photos-opens-fast/before-1-chat-390.png)

- After: upgrades/side-effects/shots/a-chat-with-photos-opens-fast/after-1-chat-390.png

![After: The conversation itself, nothing tapped. Phone](shots/a-chat-with-photos-opens-fast/after-1-chat-390.png)

The conversation itself, nothing tapped. Computer

- Before: upgrades/side-effects/shots/a-chat-with-photos-opens-fast/before-1-chat-1280.png

![Before: The conversation itself, nothing tapped. Computer](shots/a-chat-with-photos-opens-fast/before-1-chat-1280.png)

- After: upgrades/side-effects/shots/a-chat-with-photos-opens-fast/after-1-chat-1280.png

![After: The conversation itself, nothing tapped. Computer](shots/a-chat-with-photos-opens-fast/after-1-chat-1280.png)

A tap on a photo in a conversation. Phone

- Before: upgrades/side-effects/shots/a-chat-with-photos-opens-fast/before-2-tapped-390.png

![Before: A tap on a photo in a conversation. Phone](shots/a-chat-with-photos-opens-fast/before-2-tapped-390.png)

- After: upgrades/side-effects/shots/a-chat-with-photos-opens-fast/after-2-tapped-390.png

![After: A tap on a photo in a conversation. Phone](shots/a-chat-with-photos-opens-fast/after-2-tapped-390.png)

A tap on a photo in a conversation. Computer

- Before: upgrades/side-effects/shots/a-chat-with-photos-opens-fast/before-2-tapped-1280.png

![Before: A tap on a photo in a conversation. Computer](shots/a-chat-with-photos-opens-fast/before-2-tapped-1280.png)

- After: upgrades/side-effects/shots/a-chat-with-photos-opens-fast/after-2-tapped-1280.png

![After: A tap on a photo in a conversation. Computer](shots/a-chat-with-photos-opens-fast/after-2-tapped-1280.png)

### 7. Multi-machine posture

Each computer makes and keeps its own small copies, and none is sent to another one. If a photo is not here yet, it is fetched from the other computer first, as today; the small copy is made after that.

### 8. Rollback cost

Reverting brings the photos back in full size. The folder with the small copies is removed with it, because a photo that is removed later would no longer take its small copy along. Nothing refers to it.

### Conclusion

A conversation with photos no longer loads megabytes to show a small picture. To be looked at after the installation, reading only: how many bytes a conversation with ten photos loads on the web page, before and after, and how long the first small copy takes. The aim is one twentieth of the bytes or less, and less than half a second.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. Nothing repeats. A small copy is made only when somebody looks at the photo.

### Evidence pointers

tests/integration/mobile-native-media.test.ts, tests/e2e/mobile-native-media-alive.test.ts, tests/unit/console-chats-page.test.ts. To be looked at after the installation, reading only: how many bytes a conversation with ten photos loads on the web page, before and after, and how long the first small copy takes. The aim is one twentieth of the bytes or less, and less than half a second.

### Seen before

- **Searched:** the store and the routes for files of conversations, the web page for conversations, open and closed changes with the words preview, thumbnail and photo.
- **Found:** no earlier work on small copies.
- **Reused:** every check of the route that loads a photo, the store that keeps the files, and the sheet all pages use.

### Constitution check

The check was run on this record on 28 December 2026, against 113 standards. The run named five points; all are answered here.

- **Judgment within floors: 800 pixels.** On the web page a photo in a conversation is at most 360 points high, which is 720 pixels on a sharp screen. The photo itself is one tap away.
- **Judgment within floors: two thousand copies.** Together they take about 150 megabytes, and a copy that went is made again in a tenth of a second. A second limit by size would guard against nothing more.
- **Judgment within floors: one at a time.** One copy takes about a tenth of a second, and the same computer answers everybody else at the same time. Whoever would wait longer than three seconds gets the photo itself.
- **No deferrals.** The gain was measured before the change lands: 7.1 megabytes became 70 kilobytes. The look after the installation only confirms it; it stands on the builder's list of looks with a day.
- **Coherence across stores.** Right: after a revert the small copy of a photo removed later would have stayed. The way back now includes the folder.

### Second-pass review

**Reviewer:** App Performance, a session that did not write the change, read the code and the tests on 28 December 2026.

**Verdict:** CODE PASS on 28 December 2026 on head 1583a9942110f407bb9f3833d918d6abc1863d9d.

1. A small copy is asked for only behind every check of the photo itself, and conversation, person, message and photo are asked once more after the wait. Checked.
2. First reading: a photo the program was too slow for stayed large until the next start of the server. It is tried again after a minute now. Checked.
3. First reading: with a hanging program every reader waited three seconds. Now one waits in vain at most, until a small copy was ready in time again. Checked.
4. First reading: a tapped photo waited behind all small ones. It goes first now. Checked.
5. With a nearly full disk no new small copy is made, and those that are there still come. Checked.
6. After the reading the change was carried onto the present base as 3b4ee207dbbcee96c5709020d60963e1e176a31f. Compared by program: its own lines are the same. The head 1654c086a572587d26ad72356da3376db0bf2686 adds one comment to that: it says at an error branch that the photo itself is sent then.
7. In a joined run one new test was red now and then: it expected a fixed order of requests that the page signs side by side. The page is right; the test asked for an order nobody promises. It now waits for all four requests and compares them sorted. The point of the case stays: a tapped picture goes before the small ones that still wait. Tried with requests signed in chance order: the repaired case passed 210 times out of 210, the old form failed 29 times out of 30, and with the tapped picture put at the end of the queue the repaired case failed 30 times out of 30. The reader compared the repaired heads: only this one test file differs, two lines in and one out. The present head 8899de6abfa5c9408ffd2a726a5102466f87583f carries the same own lines onto release 1.3.2982, compared by program.

The pictures of the page were opened by the reviewer on 28 December 2026: before-1-chat-390.png, after-1-chat-390.png, before-1-chat-1280.png, after-1-chat-1280.png, and the pictures of the tap, before-2-tapped-390.png, after-2-tapped-390.png, before-2-tapped-1280.png, after-2-tapped-1280.png. With the small copy the conversation looks the same: the photo is sharp, in the same size and place, and nothing is cut off, moved or unclear.

Tier 1. Runtime file: src/core/AppMediaPreviews.ts, src/core/AppMediaStore.ts, src/core/AppConversationService.ts, src/server/mobileMediaRoutes.ts, src/data/state-coherence-registry.json, dashboard/console/chats.js, dashboard/console/console.css. Test file: tests/integration/mobile-native-media.test.ts, tests/e2e/mobile-native-media-alive.test.ts, tests/unit/console-chats-page.test.ts.

- **Harm removed.** A conversation loads every photo in full size, also when it is shown only as wide as a hand. A photo from a phone is several megabytes. On a slow connection a conversation with a few photos stays full of empty places for a long time, and the messages the reader wants to see wait behind them.
- **Smallest change.** The way a photo is loaded gets one more word: preview. With it the server sends a small copy, at most 800 pixels long. The computer makes it with the program macOS already has for this, once per photo, and keeps it as a cache. The web page asks for the small copy in the conversation, and for the photo itself on a tap.
- **Left out on purpose.** No outside service and no new package. Nothing is made before somebody looks at a photo. Moving pictures, videos and files come as before. A photo from Slack that another computer holds comes whole, as before. On Linux and Windows there is no such program, so the photo itself comes there. The iPhone and Mac apps ask for small copies with a version of their own.
- **Over-block and under-block.** Which size of a photo is sent to somebody who may see the photo.
- **Failure.** The photo itself comes, as before. A photo the program cannot read is not tried again until the server starts again. One for which it took too long is tried again after a minute.
- **Does the server wait?** A reader waits at most three seconds for a small copy. Once somebody has waited in vain, the photo itself comes at once for everybody, until a small copy was ready in time again. The program may run for eight seconds and is then ended.
- **Layer and authority.** None is added. A small copy follows the rights of its photo. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each computer makes and keeps its own small copies, and none is sent to another one. If a photo is not here yet, it is fetched from the other computer first, as today; the small copy is made after that.
- **External surfaces.** GET /mobile/media with `preview=1` may answer with a JPEG and the header `X-Instar-Media-Variant: preview`, and `X-Instar-Media-Sha256` names the bytes that were sent. Without that header it is the photo itself, so an older server and an older page work with a newer one. A photo in a conversation on the web page can be tapped.
- **Rollback.** Reverting brings the photos back in full size. The folder with the small copies is removed with it, because a photo that is removed later would no longer take its small copy along. Nothing refers to it.
- LIVE: on with the installation

### Seen before

- **Searched:** the store and the routes for files of conversations, the web page for conversations, open and closed changes with the words preview, thumbnail and photo.
- **Found:** no earlier work on small copies.
- **Reused:** every check of the route that loads a photo, the store that keeps the files, and the sheet all pages use.

### Constitution check

The check was run on this record on 28 December 2026, against 113 standards. The run named five points; all are answered here.

- **Judgment within floors: 800 pixels.** On the web page a photo in a conversation is at most 360 points high, which is 720 pixels on a sharp screen. The photo itself is one tap away.
- **Judgment within floors: two thousand copies.** Together they take about 150 megabytes, and a copy that went is made again in a tenth of a second. A second limit by size would guard against nothing more.
- **Judgment within floors: one at a time.** One copy takes about a tenth of a second, and the same computer answers everybody else at the same time. Whoever would wait longer than three seconds gets the photo itself.
- **No deferrals.** The gain was measured before the change lands: 7.1 megabytes became 70 kilobytes. The look after the installation only confirms it; it stands on the builder's list of looks with a day.
- **Coherence across stores.** Right: after a revert the small copy of a photo removed later would have stayed. The way back now includes the folder.

### Framework generality

It holds for every session program alike: this is how a person looks at photos, no session takes part.
