# Side-Effects Review — Group: the owner is asked about the place of the online copy, and project chats come sooner

**Version / slug:** `group-place-of-the-copy-project-chats`

**Change class:** correction — corrects: observed: in the trials of the change before this one, on 28 December 2026 with invented copies, a copy still went to an address where nobody could check who reads it, with only a sentence in the answer to the push, and its owner had no way to say that the place is theirs; and on 29 December 2026 the released apps showed only a part of the chats under their projects, because an app places a chat only once its row has come and most project chats stand on later pages of the list — surface: the online copy of an agent’s folder and the list of projects and chats in the paired apps of the owner

1. **Harm, one per member:** (1) The folder of an agent holds memory and conversations. Where the program could not check who reads the address of its online copy, it sent the copy anyway and said so in one sentence. (2) A chat that belongs to a project and was quiet for a while was missing under its project until the owner had scrolled far enough down. The project looked smaller than it is.
2. **Smallest change:** (1) One card on the Work page and one tap of the owner for exactly one address; one small note on the computer remembers that the owner was asked. LIVE: on with the installation; it asks only where nobody can check who reads the address. (2) The server adds the missing rows to a field that the released apps already read. LIVE: on with the installation, for the paired apps of the owner; one setting switches it off without a restart.
3. **Left out:** (1) What is in the copy stays. An address that everybody can read always stops, and an address that asks for a sign-in gets the copy as before. (2) The page itself, its order, the pins, the unread total and who may see which chat stay as they are. The dashboard and the agent get nothing more. A chat that only another computer holds comes with its own page, as before.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| The owner says whether the place of the online copy is private | group-place-of-the-copy-project-chats.md | upgrades/side-effects/place-of-the-copy-project-chats.eli16.md |
| The first page of the app brings more chats of the projects | group-place-of-the-copy-project-chats.md | upgrades/side-effects/place-of-the-copy-project-chats.eli16.md |

The members share no file. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** both belong to what the owner sees and decides: where the online copy may go, and which chats stand under a project, and they are independent. One test run serves them, and each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; no member reads what another one writes.
- **Which setting removes it?** For the online copy a revert does. For the project chats one setting, on when absent, read at every reading.

## Side-effects questions

1. **Over-block:** An owner with a server of their own is asked once for each address, and again when the words on the card change. The first answer of the list becomes larger; it stops at 300 added rows and 120,000 bytes before packing.
2. **Under-block:** An owner can say yes to a place that others can read; the card says plainly that it could not be checked. Just after a start a chat whose newest message is not known yet is left out of that one reading rather than shown as read.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** Only the tap of the owner is a yes. No agent can give it. The rows go only to a paired device of the owner, and each passes the same check as before. See docs/signal-vs-authority.md.
5. **Interactions:** none between the members; they share no file. When the answer of the owner cannot be read, nothing is sent and the message says what to do. The copy on the computer is always saved. When the added rows cannot be made, the page is sent as before, without them.
6. **External surfaces:** POST /git/push can refuse with new reasons and takes one new field, to; the status shows the address without a sign-in; The first page of the list carries more rows in pinnedRows for a paired app of the owner; pinnedRefs alone says what is pinned. The setting is mobilePairing.native.projectRows.enabled.
7. **Multi-machine posture:** Each computer sends its own copy and asks its own question, and the card names the computer; one with an older version sends as before until its update. The computer that answers adds only the chats it holds itself and waits for no other.
8. **Rollback cost:** revert the commit, or one member's files. The note and the card stay and are no longer read; a copy then goes on as before. The setting switches the added rows off at the next reading; nothing is stored.

## Framework generality

The copy is the same for every engine. The list is the same for every engine.

## Self-action

unbounded-self-action: no timer or job is added.

## Tests

- The place of the copy, joined with main, on 28 and 29 December 2026: without the repair but with the new tests exactly the nineteen planned cases of 71 fail. With it all 3831 cases of the 216 named files pass, taken over two runs on two Macs, none skipped.
- The project chats, joined with main, on 29 December 2026: without the repair but with the new tests exactly the seven planned cases of 91 fail. With it all 2488 cases of the 151 named files pass, on Linux and on the Mac mini; one more is switched off in main itself.

## 6b. Operator-surface quality

No page is new; the question is an ordinary card on the Work page. No page is new; the apps show the added rows with what they already have.

## 6c. Delight the user

What was wrong or incomplete is right.

No visible change: no rendered screen differs.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop, timer or retry. No loop. No loop.

## Seen before

- **Searched:** see each member's section, by its author (2026-12-26 or 2026-12-27).
- **Found:** see each member's section.
- **Differs:** The look at the address existed; the question to the owner is new. The field and its reading in the apps existed; only more rows come in it.

## Constitution check

Checked for each change by 29 December 2026 (one check for the place of the copy; one check for the project chats), every run completed; every point is answered in the member's record: One completed check for the place of the copy against 113 standards with nine possible points, all answered in its record, One completed check for the project chats against 113 standards with five possible points, all answered in its record.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

## Member: An owner says whether the place of the online copy is private

- **Harm:** An owner can have the folder of their agent copied to an address of their own choice. Where the program cannot check who reads that address, it sent the copy anyway and said so in one sentence, often to nobody but the agent. The folder holds memory and conversations. Stopping every such copy would be wrong too: an owner with a server of their own would lose their second copy with an update.
- **Smallest change:** one card on the Work page, one tap by the owner, for exactly one address. The question is an ordinary card and the answer an ordinary approval, so there is no new screen, no new right and no new setting. One small note on the computer remembers that the owner was asked.
- **Left out on purpose:** what is in the copy, an address that everybody can read (it always stops), an address that asks for a sign-in (it gets the copy as before, unless its owner stopped it on the card), and the online copy that the agent sets up by itself with its own check.

### Summary of the change

backupPlaceQuestion.ts: the words of the card, what counts as a yes or as taken back, and the note; gitAddressReaders.ts: tells an answer that is only missing now from an address that nobody can check; GitStateManager.ts: asks for the owner’s answer where nobody can tell, remembers where the last copy went, and shows addresses without a sign-in; SafeGitExecutor.ts: the same for the record of Git commands; git.ts: hands the push to the running agent when the owner decides; routes.ts and workBoardRoutes.ts: give the push the board, and finish the card after the yes.

### Decision-point inventory

One, and it is the owner’s. The program only decides, by fixed rules, whether it has to ask.

### 1. Over-block

A copy to an address that nobody can check waits for the owner. An address with a part after ? or #, with more than 200 characters or with signs outside plain letters gets nothing where nobody can check it, because it cannot be shown whole; the message says how to name it. Once the owner was asked, a copy by command waits while the agent is stopped, also at an address that asks for a sign-in, because nobody can tell then whether the owner stopped it. The same holds when the Work Board is switched off for good, and also when the question was about another address. If the note on the computer is damaged, the owner is asked again.

### 2. Under-block

A change of the setting and of Git’s own address outside the program, before the first copy after the update, leaves no trace. On an installation without a Work page that new address would then count as the old one.

### 3. Level-of-abstraction fit

Simplest sound route: the function that sends, because no caller can forget the question there, and the Work page, because the owner already approves things there.

### Framework generality

No framework difference. The question is asked by the server for claude-code, codex-cli, gemini-cli and every other framework.

### 4. Signal and authority

The owner’s own tap is the only yes. It counts for one address, one computer, one owner and the words that stood on the card. No agent can give it, and closing the card by an agent does not either. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No model takes part.

### 5. Interactions

The refusal of an open address runs first and no yes changes it; it ends a yes that was given before. The card is finished by the server after the yes, so it does not stay on the list; the yes goes on until it is taken back.

### 6. External surfaces

A card on the Work page. POST /git/push can refuse with new reasons and takes one new field, to, with which the command line says which address it means. The status shows the address without a sign-in.

### 7. Multi-machine posture

Each computer sends its own copy, so each asks its own question, and the card names the computer. The note stays on that computer. A computer with an older version sends as before until it is updated.

### 8. Rollback cost

Revert the commit. The note and the card stay and are no longer read; a copy then goes on as before this change, with the sentence that it could not be checked.

### Conclusion

Where nobody can check who reads the copy, its owner decides. To be looked at after the installation: after it the session that built it goes through the whole way once on a throwaway agent with an invented copy and an empty folder in the place of the other side: the card, the yes, the copy, Reopen, and nothing sent after it. After seven days it counts on our own computers, without any address, how many such cards were made and how many of them stood at an address that later asked for a sign-in; the second number should be zero.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. One card for one address. Without an answer it stays there as an open question and nothing repeats by itself.

### Evidence pointers

tests/unit/backup-place-question.test.ts, tests/unit/git-address-readers.test.ts, tests/unit/git-state-own-rules.test.ts, tests/e2e/work-board-alive.test.ts, tests/e2e/recommended-services-alive.test.ts. To be looked at after the installation: after it the session that built it goes through the whole way once on a throwaway agent with an invented copy and an empty folder in the place of the other side: the card, the yes, the copy, Reopen, and nothing sent after it. After seven days it counts on our own computers, without any address, how many such cards were made and how many of them stood at an address that later asked for a sign-in; the second number should be zero.

### Seen before

- **Searched:** every way that sends the folder, what a card can hold and who can approve it, and every place that prints the address.
- **Found:** a card that the server writes itself needs the owner’s own tap under every setting of the board, and a change of its words ends an earlier yes. That is all the question needs.
- **Also found:** the address was printed with a user name and a password in it, in the status, in errors and in the record of Git commands. It is printed without them now, and without any part after ? or #.
- **Honest limit:** Git keeps no record of where a push went. An installation from before this change therefore goes on once at the address Git already had. If somebody changed both the setting and Git’s own address outside the program before that first copy, nothing shows it.

### Constitution check

One completed run on the final record on 29 December 2026 at 04:18 Pacific, 113 standards, nine possible points, all answered here:

- **200 characters and plain letters are fixed limits (Judgment Within Floors):** they hold only where nobody can check who reads the copy, because only there the owner has to see the whole address on a card. A longer address or one with other letters works as before at a place that asks for a sign-in. The message says how to name it.
- **An address that asks for a sign-in gets the copy without a question (Purpose, least revelation):** true, and as before this change. A sign-in shows that not everybody can read there; whom the owner lets in there is the owner's own matter, and no program can see it from outside.
- **After a question about one place, a copy by command to another place waits while the agent is stopped (Boundaries Come From Governance, Not Self-Declaration):** true, and the record names it as the cost. Without the running agent nobody can read what the owner answered. It is a wait and no loss: with the agent running the copy goes. If one real case shows that it is in the way, the note can also say which address was asked about.
- **Each computer asks for itself (Always a Multi-Machine Entity):** the card says which computer it is about, because each one may send to a place of its own. The answer itself stands on the shared board, so the owner can give it from anywhere.
- **The first copy after the update trusts the address that Git and the setting both name (Verify the State, Not Its Symbol):** true, and the record names it as a limit. Git keeps no record of where a push went. To stop there would take the second copy from owners who cannot be asked yet. The reader of this change asked for exactly this order. From the first copy on, the computer has its own note.
- **An address with a part after ? or # is refused (Boundaries Come From Governance, Not Self-Declaration):** such a part often signs in. Shown on a card it would be told; left out, the owner would say yes to something they did not see. The message says how to name the address. An ordinary Git address needs no such part.
- **A yes for each computer, and again when the words change (Every Authorization Is a Candidate Standing Grant):** the yes is a standing one: it holds for every later copy until it is taken back. Each computer sends its own copy, perhaps to its own place. If the list of what is in the copy changes, the owner said yes to something else, so the question comes again. A mere change of wording should not come often; it is one line of the program.
- **No Work page, no way to say yes to a new address (The Person Decides; the Agent Does the Rest):** true, and it is said in the text for owners. The Work page is where the server can tell the owner's own tap from an agent's word. The message names the way: start the agent with its Work Board switched on.
- **Nothing is counted on the installations of others (Observability):** a refused copy says so to whoever asked for it, and the open card stands on the owner's list. After seven days two counts without any address are made on our own computers: how many cards, and how many of them were not needed.
- **A new step for owners (Security Fixes Keep the Experience Whole):** the step comes only where the program cannot find out, once for each address. An address that asks for a sign-in, which is the usual case, works as before without a question, and a copy that worked goes on where its owner cannot be asked.

### Second-pass review

**Reviewer:** Identity and Security Levels, a session that did not write the change, read the full difference on 28 December 2026 in several rounds, and each correction after them.

**Verdict:** PASS

No Security Stalls, a second session that did not write the change, read the whole difference and the last corrections too, and passed them.

1. The first round found that a shared history does not prove that the last copy went to this address. The computer now keeps its own note of where the last copy went.
2. It found that an error of the board looked the same as a board that never existed. They are told apart now, and the note stands before the card does.
3. It found that the server finished any card with the same item in its list. It finishes only its own card now.
4. A later round found that a part after ? or # could be printed. Such an address is refused and printed nowhere.
5. It then asked that an update stops no working copy before its owner can be asked. An installation without a Work page goes on at the address it had.
6. After that, a change of the address before the first copy after the update is noticed when it is made by the program. A change of both the setting and Git’s own address outside the program stays a limit, and the record says so.
7. Both readers asked what counts when an address that asked for a sign-in gives no answer once. The computer now notes the sign-in with the copy itself. The note ends when the address is seen open to everybody, moves or changes, and for good once the owner was asked.
8. They asked that a card the owner stopped also stops a copy at a sign-in. It does, and a card that only waits stops nothing there.
9. The last round found that an approval of older words, arriving late from another computer, could have opened the way again, and that a certificate that does not fit counted as a missing answer. Both are corrected, each with a case.

The first run of all tests found that the new file borrowed a writing helper from the module for identity keys, which only named files may use. It read no key. The file now writes with the project's own safe writer and no longer touches that module; the reviewers read the two changed lines, and the tests around them ran again on the final lines.

Tier 1. Runtime file: src/core/backupPlaceQuestion.ts, src/core/gitAddressReaders.ts, src/core/GitStateManager.ts, src/core/SafeGitExecutor.ts, src/commands/git.ts, src/server/routes.ts, src/server/workBoardRoutes.ts. Test file: tests/unit/backup-place-question.test.ts, tests/unit/git-address-readers.test.ts, tests/unit/git-state-own-rules.test.ts, tests/e2e/work-board-alive.test.ts, tests/e2e/recommended-services-alive.test.ts.

- **Harm removed.** An owner can have the folder of their agent copied to an address of their own choice. Where the program cannot check who reads that address, it sent the copy anyway and said so in one sentence, often to nobody but the agent. The folder holds memory and conversations. Stopping every such copy would be wrong too: an owner with a server of their own would lose their second copy with an update.
- **Smallest change.** One card on the Work page, one tap by the owner, for exactly one address. The question is an ordinary card and the answer an ordinary approval, so there is no new screen, no new right and no new setting. One small note on the computer remembers that the owner was asked.
- **Left out on purpose.** What is in the copy, an address that everybody can read (it always stops), an address that asks for a sign-in (it gets the copy as before, unless its owner stopped it on the card), and the online copy that the agent sets up by itself with its own check.
- **Over-block and under-block.** An owner can say yes to a place that others can read. The card says plainly that it could not be checked. A place that asked for a sign-in and became open to everybody just while it gives no answer still gets that copy; no such case is known.
- **Failure.** If the answer of the owner cannot be read, nothing is sent, and the message says what to do. The copy on the computer is always saved.
- **Does the server wait?** The check of the address takes up to twenty seconds, as before. The owner’s answer has no limit in time, and nothing else waits for it.
- **Layer and authority.** The owner’s own tap is the only yes. It counts for one address, one computer, one owner and the words that stood on the card. No agent can give it, and closing the card by an agent does not either. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each computer sends its own copy, so each asks its own question, and the card names the computer. The note stays on that computer. A computer with an older version sends as before until it is updated.
- **External surfaces.** A card on the Work page. POST /git/push can refuse with new reasons and takes one new field, to, with which the command line says which address it means. The status shows the address without a sign-in.
- **Rollback.** Revert the commit. The note and the card stay and are no longer read; a copy then goes on as before this change, with the sentence that it could not be checked.
- LIVE: on with the installation; the owner is asked only where nobody can check who reads the address

### Seen before

- **Searched:** every way that sends the folder, what a card can hold and who can approve it, and every place that prints the address.
- **Found:** a card that the server writes itself needs the owner’s own tap under every setting of the board, and a change of its words ends an earlier yes. That is all the question needs.
- **Also found:** the address was printed with a user name and a password in it, in the status, in errors and in the record of Git commands. It is printed without them now, and without any part after ? or #.
- **Honest limit:** Git keeps no record of where a push went. An installation from before this change therefore goes on once at the address Git already had. If somebody changed both the setting and Git’s own address outside the program before that first copy, nothing shows it.

### Constitution check

One completed run on the final record on 29 December 2026 at 04:18 Pacific, 113 standards, nine possible points, all answered here:

- **200 characters and plain letters are fixed limits (Judgment Within Floors):** they hold only where nobody can check who reads the copy, because only there the owner has to see the whole address on a card. A longer address or one with other letters works as before at a place that asks for a sign-in. The message says how to name it.
- **An address that asks for a sign-in gets the copy without a question (Purpose, least revelation):** true, and as before this change. A sign-in shows that not everybody can read there; whom the owner lets in there is the owner's own matter, and no program can see it from outside.
- **After a question about one place, a copy by command to another place waits while the agent is stopped (Boundaries Come From Governance, Not Self-Declaration):** true, and the record names it as the cost. Without the running agent nobody can read what the owner answered. It is a wait and no loss: with the agent running the copy goes. If one real case shows that it is in the way, the note can also say which address was asked about.
- **Each computer asks for itself (Always a Multi-Machine Entity):** the card says which computer it is about, because each one may send to a place of its own. The answer itself stands on the shared board, so the owner can give it from anywhere.
- **The first copy after the update trusts the address that Git and the setting both name (Verify the State, Not Its Symbol):** true, and the record names it as a limit. Git keeps no record of where a push went. To stop there would take the second copy from owners who cannot be asked yet. The reader of this change asked for exactly this order. From the first copy on, the computer has its own note.
- **An address with a part after ? or # is refused (Boundaries Come From Governance, Not Self-Declaration):** such a part often signs in. Shown on a card it would be told; left out, the owner would say yes to something they did not see. The message says how to name the address. An ordinary Git address needs no such part.
- **A yes for each computer, and again when the words change (Every Authorization Is a Candidate Standing Grant):** the yes is a standing one: it holds for every later copy until it is taken back. Each computer sends its own copy, perhaps to its own place. If the list of what is in the copy changes, the owner said yes to something else, so the question comes again. A mere change of wording should not come often; it is one line of the program.
- **No Work page, no way to say yes to a new address (The Person Decides; the Agent Does the Rest):** true, and it is said in the text for owners. The Work page is where the server can tell the owner's own tap from an agent's word. The message names the way: start the agent with its Work Board switched on.
- **Nothing is counted on the installations of others (Observability):** a refused copy says so to whoever asked for it, and the open card stands on the owner's list. After seven days two counts without any address are made on our own computers: how many cards, and how many of them were not needed.
- **A new step for owners (Security Fixes Keep the Experience Whole):** the step comes only where the program cannot find out, once for each address. An address that asks for a sign-in, which is the usual case, works as before without a question, and a copy that worked goes on where its owner cannot be asked.

### Framework generality

No framework difference. The question is asked by the server for claude-code, codex-cli, gemini-cli and every other framework.

## Member: The first page of the app brings more chats of your projects

- **Harm:** A chat that belongs to a project should stand under it. The released apps know this only for chats whose row they already have. They read the list page by page, newest first, so a project chat that was quiet for a while is missing under its project until the owner scrolls far enough down. The project looks smaller than it is, and the chat cannot be found where it belongs.
- **Smallest change:** the server adds the missing rows to a field the released apps already read. Three simple ways were looked at. A larger first page would make the list and its numbers different for everybody. New versions of the apps are being built, but have to reach every device first. The field for pinned chats takes full rows already, and an app decides by another field what is pinned, so nothing new has to be learned by the apps.
- **Left out on purpose:** the page itself, its order, the place where the next page begins, the unread total, what is pinned, who may see which chat, and every later page. The dashboard and the agent's own reading get nothing more.

### Summary of the change

mobileConversationRoutes.ts: who gets the rows, which ones, and the limits; ConversationUnreadService.ts: whether something is unread, from the newest message alone; AgentServer.ts: the switch, read from the settings while running, and the newest message from memory; TelegramAdapter.ts: the memory of newest messages is also begun at a start that only sends.

### Decision-point inventory

None. All of it follows records and fixed rules.

### 1. Over-block

Nothing is refused.

### 2. Under-block

A project chat beyond the limits, or one that only another computer holds, comes with its later page, as before; an app that reads only the first page does not show it. While the project records cannot be read completely, no row carries a project and none is added.

### 3. Level-of-abstraction fit

Simplest sound route: the server's list of conversations, because it already knows the project of each chat and every released app reads it.

### Framework generality

No framework difference. The list is built in the server, the same for claude-code, codex-cli, gemini-cli and any other framework.

### 4. Signal and authority

No change. The rows go only to a paired device of the owner that is no browser, and each passes the same check as a row of the page. They open nothing and place nothing. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment of a model is involved.

### 5. Interactions

The section for old chats of the agent is not touched: a chat under a project never stands there. A chat on the page or among the pins is not sent a second time.

### 6. External surfaces

No new address and no new field. The existing field pinnedRows of the first page carries more rows for a paired app of the owner; pinnedRefs alone says what is pinned. One setting, mobilePairing.native.projectRows.enabled, on when absent, read again at every reading of the list.

### 7. Multi-machine posture

The computer that answers adds only chats it holds itself, at the newest date it already knows from the others. It asks no other computer for this and waits for none.

### 8. Rollback cost

Set mobilePairing.native.projectRows.enabled to false; it acts at the next reading, without an installation or a restart. Or revert the commit. Nothing is stored.

### Conclusion

In the apps people already have, a project shows at once the chats that the answering computer holds, up to the limits; the rest comes with later pages, as before. Nothing else in the list changes. To be looked at after the installation: the session that built it reads the first page before and after it, twenty times each, and compares size and time, the middle and the slowest tenth. It counts how many project chats there are in all, how many of them this computer holds, and how many came with the first page; the aim is all that this computer holds, up to three hundred. It looks at the released app for the computer once: the chats stand under their projects, and nothing new stands among the pinned ones.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. No loop and no timer. Everything is decided when the list is read. The part ends when both new versions of the apps are on the owner's devices. That end is an entered order with a date, held by the session that brings the new apps out.

### Evidence pointers

tests/unit/conversation-unread-no-log-scan.test.ts, tests/unit/telegram-latest-topic-entries.test.ts, tests/integration/mobile-native-conversations-gaps.test.ts, tests/e2e/mobile-native-conversations-alive.test.ts. To be looked at after the installation: the session that built it reads the first page before and after it, twenty times each, and compares size and time, the middle and the slowest tenth. It counts how many project chats there are in all, how many of them this computer holds, and how many came with the first page; the aim is all that this computer holds, up to three hundred. It looks at the released app for the computer once: the chats stand under their projects, and nothing new stands among the pinned ones.

### Seen before

- **Searched:** how each app reads the first page, which field makes a pin, and which numbers an app adds up from the rows it is given.
- **Found:** the apps for the phone and the computer take every row of this field and make a pin only from the separate list of pins. The dashboard shows every row of the field as pinned, so a browser is left out by name.
- **Also found:** an app adds up the number on its icon from the unread numbers of app chats. The added chats therefore say that something is unread, but not how much, and the number does not jump.
- **Found when measured:** right after a start of the server, counting the unread messages of an added Telegram chat reads the message log once for each chat that is not in memory. The newest message alone gives the same yes or no and is already in memory, so that is what decides now.
- **Honest limit:** a chat that only another computer of the agent holds is not among the added rows. It comes with its own page, as before. A chat whose newest message is not known yet, just after a start, is left out of that one reading rather than shown as read; a later reading brings it, once the newest messages are known. Until then an app may show it from its own list of Telegram topics, outside its project, as it did before this change. The server now begins to learn the newest messages at every kind of start, so this moment is short; it can not promise to be done before a first request that comes at once.

### Constitution check

One completed run on the final record on 29 December 2026 at 05:43 Pacific, 113 standards, five possible points, all answered here:

- **Three hundred chats is a fixed number (Judgment Within Floors):** it is a floor for one help that will be taken out again, not a judgment on chats. Every added row passes the same check as a row of the page, one after the other, so the number holds the work for one reading of the list. The 301st chat is not refused: it comes with its later page, as before.
- **A hundred and twenty thousand bytes is a fixed number (Judgment Within Floors):** the session that watches the speed of the apps set it, from a measured list and what it becomes when packed. The server does not know how fast the connection of an app is. A limit that adapts itself would need a new measurement in each app, for a part that ends when the new apps are there. What does not fit is not lost: the newest come first, the rest comes with its page.
- **Only chats of the answering computer are added (Always a Multi-Machine Entity):** right as a limit, and the record names it. The list itself stays one list over all computers: a chat that another computer holds comes with its own page, as today, with the same project. Adding it to the first page would mean asking the other computers before the first answer, or keeping one more shared copy for a part that will be taken out again. The newest date that is already known from the others is used. The look after the installation counts all project chats, those of this computer, and those that came.
- **A paired member of the team gets no added rows (An Instar Agent Always Serves a Team):** right as a limit of this first help. The fault was seen in the apps of the owner, and the order was to widen nothing for anybody else. A member keeps the same list as today, with the same project on each row the member may see, and loses nothing. The new versions of the apps ask for these rows themselves, for every person, under the checks of each row.
- **The planned look names only the app for the computer (Live-User-Channel Proof Before Done):** the phone is not forgotten. Both released apps were read for what they do with such a row, and the session that builds the apps tries the reading code of both with rows like these before the part is used. The look after the installation on a running app is made on the computer, because the owner is asked for nothing on the phone.

### Second-pass review

**Reviewer:** Identity and Security Levels, a session that did not write the change, read the full difference on 29 December 2026 in two rounds.

**Verdict:** PASS

1. The rows go only to a paired device whose person is the owner, and to no browser. A browser is told by what was registered at pairing, not by its shown name.
2. The first reading ran the new part with prepared rows. Requests as a browser, as a team member, as another role and with the agent's own access key got none.
3. It found that the limit in bytes did not count the brackets and commas of the list: it was passed by 173 bytes. They are counted now, a case asserts the limit exactly, and a second run with long and with multibyte names stayed under it.
4. It asked for cases with a reader who is not the owner and with a hidden chat. Both are in.
5. Every added row passes the same check as a row of the page before anything is read from it.
6. A later reading on the same day covered the unread mark, which comes from the newest message alone: the permission check stands before the read mark and before the newest message, no number leaves with an added row, and nobody new gets one. It noted the limits: just after a start one shared reading of the message log runs in the background, a newest message without a usable id or time is still counted, and a chat without a stored read mark says read.
7. The last difference, one statement that begins the memory of newest messages also at a start that only sends, was read and passed: it starts the same reading as before and opens nothing new. It asked the record to say that the start begins this reading but cannot promise that it is done before a first request that comes at once.

Tier 1. Runtime file: src/server/mobileConversationRoutes.ts, src/core/ConversationUnreadService.ts, src/messaging/TelegramAdapter.ts, src/server/AgentServer.ts. Test file: tests/unit/conversation-unread-no-log-scan.test.ts, tests/unit/telegram-latest-topic-entries.test.ts, tests/integration/mobile-native-conversations-gaps.test.ts, tests/e2e/mobile-native-conversations-alive.test.ts.

- **Harm removed.** A chat that belongs to a project should stand under it. The released apps know this only for chats whose row they already have. They read the list page by page, newest first, so a project chat that was quiet for a while is missing under its project until the owner scrolls far enough down. The project looks smaller than it is, and the chat cannot be found where it belongs.
- **Smallest change.** The server adds the missing rows to a field the released apps already read. Three simple ways were looked at. A larger first page would make the list and its numbers different for everybody. New versions of the apps are being built, but have to reach every device first. The field for pinned chats takes full rows already, and an app decides by another field what is pinned, so nothing new has to be learned by the apps.
- **Left out on purpose.** The page itself, its order, the place where the next page begins, the unread total, what is pinned, who may see which chat, and every later page. The dashboard and the agent's own reading get nothing more.
- **Over-block and under-block.** The first answer of the list becomes larger. It is held at three hundred rows and a hundred and twenty thousand bytes, before packing.
- **Failure.** If the added rows cannot be made, the page is sent as before, without them.
- **Does the server wait?** No other computer is asked. The list of this computer's own chats, already in memory for the page, is gone through once more. For an added Telegram chat only its newest message is looked at, in memory, so the message log is not read once per chat. Only a newest message without a usable id or time is counted as before. Just after a start the memory of newest messages is filled by one shared reading of the log in the background, as today; it now also begins when a server starts that only sends Telegram messages.
- **Layer and authority.** No change. The rows go only to a paired device of the owner that is no browser, and each passes the same check as a row of the page. They open nothing and place nothing. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The computer that answers adds only chats it holds itself, at the newest date it already knows from the others. It asks no other computer for this and waits for none.
- **External surfaces.** No new address and no new field. The existing field pinnedRows of the first page carries more rows for a paired app of the owner; pinnedRefs alone says what is pinned. One setting, mobilePairing.native.projectRows.enabled, on when absent, read again at every reading of the list.
- **Rollback.** Set mobilePairing.native.projectRows.enabled to false; it acts at the next reading, without an installation or a restart. Or revert the commit. Nothing is stored.
- LIVE: on with the installation, for the paired apps of the owner; it goes away again once both new versions of the apps are on the owner's devices

### Seen before

- **Searched:** how each app reads the first page, which field makes a pin, and which numbers an app adds up from the rows it is given.
- **Found:** the apps for the phone and the computer take every row of this field and make a pin only from the separate list of pins. The dashboard shows every row of the field as pinned, so a browser is left out by name.
- **Also found:** an app adds up the number on its icon from the unread numbers of app chats. The added chats therefore say that something is unread, but not how much, and the number does not jump.
- **Found when measured:** right after a start of the server, counting the unread messages of an added Telegram chat reads the message log once for each chat that is not in memory. The newest message alone gives the same yes or no and is already in memory, so that is what decides now.
- **Honest limit:** a chat that only another computer of the agent holds is not among the added rows. It comes with its own page, as before. A chat whose newest message is not known yet, just after a start, is left out of that one reading rather than shown as read; a later reading brings it, once the newest messages are known. Until then an app may show it from its own list of Telegram topics, outside its project, as it did before this change. The server now begins to learn the newest messages at every kind of start, so this moment is short; it can not promise to be done before a first request that comes at once.

### Constitution check

One completed run on the final record on 29 December 2026 at 05:43 Pacific, 113 standards, five possible points, all answered here:

- **Three hundred chats is a fixed number (Judgment Within Floors):** it is a floor for one help that will be taken out again, not a judgment on chats. Every added row passes the same check as a row of the page, one after the other, so the number holds the work for one reading of the list. The 301st chat is not refused: it comes with its later page, as before.
- **A hundred and twenty thousand bytes is a fixed number (Judgment Within Floors):** the session that watches the speed of the apps set it, from a measured list and what it becomes when packed. The server does not know how fast the connection of an app is. A limit that adapts itself would need a new measurement in each app, for a part that ends when the new apps are there. What does not fit is not lost: the newest come first, the rest comes with its page.
- **Only chats of the answering computer are added (Always a Multi-Machine Entity):** right as a limit, and the record names it. The list itself stays one list over all computers: a chat that another computer holds comes with its own page, as today, with the same project. Adding it to the first page would mean asking the other computers before the first answer, or keeping one more shared copy for a part that will be taken out again. The newest date that is already known from the others is used. The look after the installation counts all project chats, those of this computer, and those that came.
- **A paired member of the team gets no added rows (An Instar Agent Always Serves a Team):** right as a limit of this first help. The fault was seen in the apps of the owner, and the order was to widen nothing for anybody else. A member keeps the same list as today, with the same project on each row the member may see, and loses nothing. The new versions of the apps ask for these rows themselves, for every person, under the checks of each row.
- **The planned look names only the app for the computer (Live-User-Channel Proof Before Done):** the phone is not forgotten. Both released apps were read for what they do with such a row, and the session that builds the apps tries the reading code of both with rows like these before the part is used. The look after the installation on a running app is made on the computer, because the owner is asked for nothing on the phone.

### Framework generality

No framework difference. The list is built in the server, the same for claude-code, codex-cli, gemini-cli and any other framework.
