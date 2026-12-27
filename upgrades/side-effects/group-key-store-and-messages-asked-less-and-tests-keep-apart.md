# Side-Effects Review — Group: an agent asks its key store and a finished message index less often, and tests keep out of the real agent list

**Version / slug:** `group-key-store-and-messages-asked-less-and-tests-keep-apart`

**Change class:** correction — corrects: observed: on 27 December 2026 the server of an agent on Linux stood still for about half a second twice a minute while it asked the key store of the system for a key that is not there; on 25 and 27 December 2026 a server answered nobody for seconds at a time while it read a search index again that was already complete; on 27 December 2026 a test machine listed an agent as running that only a test had made, and therefore said of itself that it could not come back alone after a restart — surface: reading the agent's own stored secrets on Linux and the background work that prepares conversations for search by meaning and the agent list of a machine on which the test suite runs

1. **Harm, one per member:** (1) On 27 December 2026 the server of one agent on Linux asked the key store of the system 66 times in 35 minutes. Each question took 450 milliseconds on average, and the server answered nobody meanwhile. The answer was the same every time: there is no key here. (2) On 25 and 27 December 2026 the server of one agent stood still for seconds, again and again. One measured cause: the index for search by meaning was complete, and still every message in it was looked up again on every round, hundreds in one go. On 27 December that was about a fifth of its computing time. (3) Every machine keeps a list of the agents that run on it. On 27 December 2026 an end-to-end test had run the real first setup, and that wrote its throwaway agent into the real list of a test machine. For ten minutes it counted as running, and the check before a restart refused for this reason.
2. **Smallest change:** (1) On Linux the answer of the key store is remembered for ten minutes instead of one, a found key as well as the confirmed answer that there is none. Before the secrets are saved, the store is always asked afresh. LIVE: on with the installation. (2) After a complete pass over a source its older messages are left alone for an hour, and while messages are looked up the server gets a turn after every 25. The design text docs/specs/conversation-search.md and its plain overview docs/specs/conversation-search.eli16.md say so now. LIVE: on with the installation. (3) The common setup of all tests gives every test worker a temporary list of its own. The path of the list looks at it only while the real home folder of the account is in use. Five older tests named the real folder by hand and now ask for it. LIVE: for test runs, with the landing.
3. **Left out:** (1) The Mac keeps its minute, because the harm was not seen there. A failed question is never remembered, as before. (2) The pass itself stays, because without it a message that was edited or came late from another computer would never be found by meaning. The newest messages are still checked on every round. (3) Tests that bring a home folder or a list of their own keep it. Entries that old test runs wrote stop counting after ten minutes by themselves.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| An answered question is remembered for ten minutes, and a save always asks afresh | group-key-store-and-messages-asked-less-and-tests-keep-apart.md | upgrades/side-effects/key-store-and-messages-asked-less-and-tests-keep-apart.eli16.md |
| A complete index is left alone for an hour, and the server gets a turn while messages are looked up | group-key-store-and-messages-asked-less-and-tests-keep-apart.md | upgrades/side-effects/key-store-and-messages-asked-less-and-tests-keep-apart.eli16.md |
| The list a test uses is never the real one of the machine | group-key-store-and-messages-asked-less-and-tests-keep-apart.md | upgrades/side-effects/key-store-and-messages-asked-less-and-tests-keep-apart.eli16.md |

The members share no file. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** each corrects one thing that was seen or measured on a running server, and they are independent. One test run serves them, and each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; no member reads what another one writes.
- **Which setting removes it?** None is needed; a revert does.

## Side-effects questions

1. **Over-block:** A key that another program puts into the key store, or changes there, is noticed by a running agent on Linux up to ten minutes later instead of one. An older message that was edited, or came late from another computer, can be missing from search by meaning for up to an hour plus the next pass; keyword search finds it at once. It changes the common setup of every test, so a red test about agent lists or agent tokens looks at this change first.
2. **Under-block:** The questions themselves are as slow as before; there are only fewer. During a pass the look-ups still cost the same time in total; they are only spread out. A test that removes the value, or a machine without an entry for the account, still reaches the real list, as every test did before.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** no member gains authority. The key stays in the memory of the same program, on Linux for ten minutes instead of one, and nobody new can read it. See docs/signal-vs-authority.md.
5. **Interactions:** none between the members; they share no file. If the fresh look before a save fails, the remembered key is used, as before, so that no new key takes the place of a good one. The rest of the index is kept in memory only, so after a server start the first pass runs at once, as before. The tokens that agents use among themselves lie beside the list and move with it.
6. **External surfaces:** On Linux the key store of the system is asked less often for reading and once more for each save; Search by meaning finds an edited or late older message later than before, and new messages as quickly as before; For the program outside of tests nothing is different.
7. **Multi-machine posture:** each computer remembers the answer of its own key store, only in the memory of the running program. Each computer indexes the messages it holds itself. The list of a test lies in a temporary folder of that test. Nothing is sent to other computers.
8. **Rollback cost:** revert the commit, or one member's files. Nothing is stored differently.

## Framework generality

All three changes are the same for claude-code, codex-cli and gemini-cli: none depends on which program runs a session.

## Self-action

unbounded-self-action: no timer or job is added.

## Tests

- The key store on Linux: without the repair, with the new tests, 3 of 14 cases fail and none was skipped; with it, joined with main, the 226 named files pass: 18176 of 18179 unit cases, 250 integration and 146 end to end. The three left out are voice notes that need a program the test machine does not have.
- The message index: without the repair, with the new tests, 2 of 24 cases fail and none was skipped, "leaves the older messages alone after a complete pass, and finds an edited one when the rest is over" and "gives the event loop a turn while it looks at messages that are already indexed"; with it, joined with main, the 114 named files pass: 17328 of 17331 unit cases, 71 integration and 19 end to end. The three left out are voice notes that need a program the test machine does not have.
- The list of agents: The new cases on the old code (head 2726dc79: tests only, without the change), joined with main, on a test machine with Linux, 27 December 2026: exactly 1 case fails, in tests/unit/test-setup-own-agent-list.test.ts: "the agent list a test uses is never the real one, also for a program the test starts". The list a test uses lies in the real account home. The other cases of the file pass on the old code: they hold the behaviour outside a test. The same cases and the neighbouring test files with the change (head dcea40ea; the sealed head has the same lines on a newer main), joined with main, on a test machine, 27 December 2026: 317 files. Unit 19332 of 19336, integration 791 of 793, end-to-end 366 of 368. None failed; the eight left out are switched off in the tests themselves or need a program, a network service or an account that this machine does not have. The case that failed on the old code passes. By name: test-setup-own-agent-list 4 of 4, agent-registry-paths 8 of 8, agent-token-manager 37 of 37, a2a-backup-routes 56 of 56, no-silent-fallbacks 11 of 11, agent-registry-isolated-process 1 of 1.

## 6b. Operator-surface quality

No new text or button.

## 6c. Delight the user

What was wrong or incomplete is right.

No visible change: no rendered screen differs.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop, timer or retry. An answered question goes to the key store on Linux at most once in ten minutes for each entry; a failed question and every save ask afresh, as the record says. The existing round of the message index does less: a complete pass is followed by an hour of rest.

## Seen before

- **Searched:** see each member's section, by its author (2026-12-27).
- **Found:** see each member's section.
- **Differs:** each correction stands in the one place where the gap was.

## Constitution check

Checked for each change on 27 December 2026 (one run each), every run completed; every point is answered in the member's record: three possible points for the key store, two corrected in the record and one answered there, two possible points for the message index, both about a fixed number and answered in the record, two possible points for the list of agents, both answered in the record.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

## Member: On Linux the agent asks the key store less often

- **Harm removed.** On 27 December 2026 the server of one agent on Linux asked the key store of the system 66 times in 35 minutes. Each question took 450 milliseconds on average, and the server answered nobody meanwhile. The answer was the same every time: there is no key here. Such an agent keeps its key in a file.
- **Smallest change.** One number and one fresh look. On Linux the answer of the key store is remembered for ten minutes instead of one. That holds for a found key and for the confirmed answer that there is none, because every reading asks for two entries. New: before the secrets are saved, the store is always asked afresh, also when a key is remembered; until now a remembered key was used without asking.
- **Left out on purpose.** The Mac keeps its minute; the harm was not seen there. A failed question is never remembered, as before. If the fresh look before saving fails, the remembered key is used, as before, so that no new key takes the place of a good one.

### Over-block and under-block

A key that another program puts into the key store, or changes there, is noticed by a running agent on Linux up to ten minutes later instead of one. Saving a secret asks the store once more than before; that is rare. The questions themselves are as slow as before, there are only fewer. Other reasons for a standing server remain, above all the start of helper programs.

### Failure modes

If another program stored the first key or exchanged it, and encrypted the store with it, reading here fails loudly for up to ten minutes instead of one; nothing is lost and it ends by itself. A restart of the server forgets the remembered answer at once. Saving asks afresh. If that fresh look fails and another program had exchanged the key shortly before, the save uses the older remembered key; the other program could then not read the store until this key is there again. That was so before as well. Setting a value reads the existing file first and refuses if none of the available keys matches the key named in its header. The writing step itself does not look at the file: if another program exchanged the key and saved in exactly that moment, and the key store then failed to answer, the save would use the old key. This was made to happen only in a trial; none of our programs exchanges a key that can be found.

### Class-Closure Declaration

`unbounded-self-action`: closure guard, bounded for reading. On Linux an answered question goes to the key store at most once in ten minutes for each entry. Two cases are outside this limit on purpose: a failed question is asked again at the next read, and every save asks afresh. tests/unit/secret-store-linux-keyring-memo.test.ts holds the time and both exceptions.

### Signal vs authority

No new decision and no new permission. See docs/signal-vs-authority.md.

### Multi-machine posture

Each computer remembers only for itself and only in the memory of the running program. Nothing is sent to other computers.

### Team posture

There is no new permission and no new reader of the key. It stays in the memory of the same program, as before, but up to ten minutes instead of one; the key file on the same computer is readable by the same account.

### Rollback cost

Revert the commit. Nothing is stored differently.

### Seen before

- **Searched:** the history of the file and the open changes that touch it.
- **Found:** #5116 of 24 December 2026, which made Linux remember "not there" for a minute at all.
- **Differs:** that change is kept with all its rules; only the length of time changes, and only on Linux.

### Constitutional review

One run on this record on 27 December 2026, completed, three possible findings.

- **Judgment Within Floors, ten minutes for both answers.** Right that ten minutes was chosen and not calculated. A read after another program exchanged the key can fail for that time instead of for one minute. It fails loudly, nothing is lost and it ends by itself. Asking again after every failed read would bring the frequent questions back in exactly the case in which no key fits for long, so it was left out. The security side accepted the ten minutes for both answers.
- **Verify the State, Not Its Symbol, "at most once in ten minutes".** Right. The sentence was too wide. It now names the two exceptions: failed questions and saves.
- **Side-Effects Review Gate, a save with a remembered key.** Right that the effect was not described. It now is, under the failure modes. The case itself existed before this change; new is that a save asks afresh first.

### Second-pass review

**Reviewer:** No Security Stalls, which did not write the change

Read on 27 December 2026 at head 6635cd22. Result: PASS for the code. The runs are read separately.

A first reading passed an earlier head. In that one a remembered key was used for saving without asking afresh. The author found it, the change was corrected and read again.

On the fresh look that fails before a save: keeping the remembered key is right. Stopping with an error would lose a save whenever the key store is slow for a moment, and making a new key would make other stores unreadable.

The security side read it as well and tried the store with stand-in key stores. It found the one case named under the failure modes, a key exchanged during a save together with a failed look, and accepted it as a note, not a condition.

### Framework generality

The change is framework-agnostic: the key store is read the same way for claude-code, codex-cli and gemini-cli.

## Member: A finished message index no longer holds up the server

- **Harm removed.** On 25 and 27 December 2026 the server of one agent stood still for seconds, again and again. A measurement showed one cause: the index for search by meaning was complete, and still every message in it was looked up again on every round, hundreds in one go, without letting the server answer in between. On 27 December that was about a fifth of its computing time.
- **Smallest change.** Two limits in one file. After a complete pass over a source, its older messages are left alone for an hour. And while messages are looked up, the server gets a turn after every 25.
- **Left out on purpose.** The pass itself: without it, a message that was edited or came late from another computer would never be found by meaning. The newest messages are still checked on every round. No new setting. Other causes of standstills are not touched here.

### Over-block and under-block

An older message that was edited, or came late from another computer, is found by meaning only after the rest and the next pass. Keyword search reads the messages themselves and is not affected. During a pass the look-ups still cost the same time in total; they are only spread out. Other reasons for a standing server remain.

### Failure modes

The rest is kept in memory only: after a server start the first pass runs at once, as before. A round that stops half-way does not start a rest. If the server closes while a round has given it a turn, that round can end with one failed look-up in its status; the next start is not affected.

### Class-Closure Declaration

`unbounded-self-action`: closure guard, bounded. A complete pass is followed by a rest of an hour and the server gets a turn every 25 look-ups; tests/unit/conversation-meaning-search.test.ts holds both.

### Signal vs authority

No new decision and no new permission. See docs/signal-vs-authority.md.

### Multi-machine posture

Each computer indexes what it holds itself. A message that arrives from another computer later than the newest ones is found by meaning after the next pass there.

### Team posture

There is no new permission. Who may find which message is decided at the search, and that is not changed.

### Rollback cost

Revert the commit. Nothing is stored differently.

### Seen before

- **Searched:** the design text of the conversation search, the history of the index and open changes that touch the same file.
- **Found:** the index of 14 November 2026, whose design text expected no cost once everything is indexed. That text (docs/specs/conversation-search.md) and its plain overview (docs/specs/conversation-search.eli16.md) are corrected with this change.
- **Differs:** that expectation did not count the look-ups. This change makes it nearly true and corrects the text.

### Constitutional review

One run on this record on 27 December 2026, completed, two possible findings, both about a fixed number.

- **Judgment Within Floors, the hour of rest.** Right that the hour was chosen and not calculated. It delays only edited and late older messages, and only in search by meaning; keyword search finds them at once and new messages are checked on every round. A rest that adapts to the load would need a measurement and a rule of its own for a small gain. The number is one constant and can be shortened if the delay is ever noticed.
- **Judgment Within Floors, a turn after every 25 look-ups.** Right that it counts messages and not time. In the measurement a round looked up hundreds of messages in one go for about four seconds; in groups of 25 a stretch is a small part of that. The feeder already gives the server a turn after each embedded message, which is the costly part. The same measurement is repeated after the installation; if single stretches are still long, time replaces the count.

### Second-pass review

**Reviewer:** Ladder Operations, which did not write the change

Read on 27 December 2026 at head 7d50ad5f. Result: PASS for the code. The runs are read separately.

One note, not a condition: a server that closes during the new pause can leave one failed look-up in the status of that round. It is named under the failure modes above.

### Framework generality

The change is framework-agnostic: the index reads stored messages and has no branch on claude-code, codex-cli or gemini-cli.

## Member: Every test worker has its own list of agents

- **Harm removed.** Every machine keeps a list of the agents that run on it. On 27 December 2026 a test machine had one agent too many in it: an end-to-end test had run the real first setup, and that wrote its throwaway agent into the real list. For ten minutes it counted as running. Programs that ask who else is on this machine then get a wrong answer; the check before a restart refused for this reason.
- **Smallest change.** The common setup of all tests gives every test worker a temporary list of its own. The path of the list looks at it only while the real home folder of the account is in use. The tokens agents use among themselves lie beside the list and move with it; five older tests named the real folder by hand and now ask for it.
- **Left out on purpose.** Tests that bring a home folder or a list of their own: they keep it. Entries already written by old test runs: they stop counting after ten minutes by themselves.

### Over-block and under-block

None known. A test that really needs the list of the machine would now see an empty one; none was found in the run. A test that removes the value itself would still reach the real list. Four places in the server name the real list by hand; they only read it. A program for terminal sessions that a test starts and leaves behind would hand the value on to later sessions, as it already does for another folder of the test setup; that was never seen.

### Failure modes

If the account has no entry in the user database, the value is not used and the path is the one of before. This changes the setup of every test: if a joined run turns red, look here first.

### Class-Closure Declaration

Not a listed class: no prompt or hook and no controller that acts by itself. The guard is the setup itself; tests/unit/test-setup-own-agent-list.test.ts holds that a test never uses the real list.

### Signal vs authority

No new decision and no new permission. See docs/signal-vs-authority.md.

### Multi-machine posture

Each machine has its own list. Only machines that run the test suite are concerned.

### Team posture

There is no new permission.

### Rollback cost

Revert the commit. Nothing is stored differently.

### Seen before

- **Searched:** the test setup, the helper that gives a single test its own list, and the same repair for the slots of started programs.
- **Found:** a helper from 25 December 2026 that six test files use, and the setting for the slots, which works the same way for all tests.
- **Differs:** the helper has to be remembered in each file. This closes it for every test, also for future ones.

### Constitutional review

One run on this record on 27 December 2026, completed, two possible findings.

- **Test Identity Never Enters Production State.** Right that the way is not walled off: a test that removes the value, or a machine without an account entry, still reaches the real list. Both are named above. Before this change every test that did not take care of itself reached it. A second guard inside the program would have to recognise tests in normal operation, and one mistake there would keep a real agent out of its list.
- **Verify the State, Not Its Symbol.** Right about the list in general: an entry counts for ten minutes after its last sign of life, and the program behind it is not asked. That rule is older and is not changed here; it also covers agents that end suddenly. This change removes the entries that never had a program.

### Second-pass review

**Reviewer:** No Security Stalls, which did not write the change

Read in two versions on 27 December 2026, the last one at head dcea40ea. Result: PASS for the code. The runs are read separately.

What the reading changed: the tokens agents use among themselves lie beside the list. Five older tests named the real folder by hand and would have failed; they now ask for the folder.

For the program outside of tests nothing changes: without the new value the path is the one of before.

### Framework generality

The change is framework-agnostic: the agent list has no branch on claude-code, codex-cli or gemini-cli.
