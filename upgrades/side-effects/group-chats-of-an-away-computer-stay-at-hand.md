- **Harm:** One agent can run on several computers, and each holds the chats that it works on. If one of them is asleep or cut off and another has started again since, the chats of the first open empty on the phone and in the browser, and are missing from the list. Nothing is lost, but the person sees an empty conversation. In a trial with two servers of an invented agent four chats opened empty in five of five tries.
- **Smallest change:** The answers that the other computers give anyway are kept in a small folder: one file for each chat and one for the list. They are used only when the other computer is silent and memory holds nothing newer. Once in five minutes the first page of the list is read, and then those chats in which something new was written.
- **Left out on purpose:** Only Telegram chats; conversations of the app have a store of their own on every computer. A copy holds the newest messages, fifty to a hundred for each chat, and no pictures or files. The list holds fifty chats for each computer. Where the connection for phones is switched off, as it is at first on every agent, nothing is taken ahead: there only a chat that was opened before is at hand. No new page and no new setting.

# Side-Effects Review — Group: chats of another computer open with their messages while it is away, also after a restart here

**Version / slug:** `group-chats-of-an-away-computer-stay-at-hand`

**Change class:** correction — corrects: observed: in a trial with two servers of one invented agent, after one was cut off and the other had started again, four of its chats opened empty in all five tries — surface: the chat list and the opened chat on a computer that answers for the others

## Summary of the change

ConversationPageCopies keeps one file for each machine and topic and one for the first list page, in state/chat-copies, folder 0700, files 0600, at most 400 files, 32 MB and seven days. Each question takes a number before it is sent, so a late answer to an older question never undoes a newer page, a refusal or a removal. The message route puts a copy when it read at least fifty rows, removes it when the machine refuses or holds none, and uses it only when that machine is silent and the page in memory is missing or older. The list route removes the list copy when the machine refuses or its whole list is empty. ConversationPeerPages.readAll keeps the parts of one read together until every machine has answered, so a page that was dropped meanwhile, or one of a machine that left, is taken out before the answer is put together; the list checks the number of the question for the same purpose. For a machine that left during the read no copy stands in. ConversationReadAhead reads the first list page of each other machine every five minutes and then at most four changed chats a minute. AgentServer opens the folder only where the machine may lead. BackupManager and GitStateManager leave the folder out.

## Composition

The single member is upgrades/side-effects/chats-of-an-away-computer-stay-at-hand.md, with its plain record upgrades/side-effects/chats-of-an-away-computer-stay-at-hand.eli16.md and its release fragment upgrades/next/chats-of-an-away-computer-stay-at-hand.md.

## Decision-point inventory

Can a copy show a chat to somebody who may not see it? No. Nothing about rights is stored; rights are decided at every read, before a copy of a chat is touched, and for every row of the list. Can an old copy hide a newer message? What a computer says now goes first, and the same message stands once. Can it look current when it is not? The opened chat still names the computer as missing. The list says that it is awaited and that the list is incomplete. Both carry the time of the copy in the answer. Are files left over? A computer that left takes its copies along, and nothing is older than seven days. If a file cannot be removed, its content is emptied. Can a late answer bring back what is gone? No. The order of the questions decides, for the files, for the pages in memory and for an answer that is just being put together.

## 1. Over-block

None. The change holds nothing back and refuses nothing.

## 2. Under-block

A chat beyond the first fifty of a computer, and messages older than the copy, stay missing while that computer is away. Without the connection for phones only chats that were opened before are there.

## 3. Level-of-abstraction fit

Simplest sound route: In the two routes that put the list and the chat together, behind the pages that memory already holds.

## Framework generality

Nothing here depends on the program that runs the agent's sessions. No model is asked.

## 4. Signal and authority

None added. A copy is no proof and no right; it is shown as what the other computer said, with the time. See docs/signal-vs-authority.md.

## 4b. Judgment-point check

No judgment. A computer is silent or it has answered; that distinction existed.

## 5. Interactions

It uses the existing signed read, so an older computer on the other side answers as it does today. Scrolling further back is never served from a copy.

## 6. External surfaces

No page changes. The list and an opened chat show rows that were missing before. An opened chat names the computer that is away as before. The list marks itself as incomplete and says that this computer is still awaited and how old its rows are, the same as it does today for rows from memory.

## 7. Multi-machine posture

Only a computer that may lead keeps copies. One that is set to watch only keeps none, and removes those it had when it starts. A computer that leaves the agent takes its copies with it at the next round.

## 8. Rollback cost

Reverting the change brings back the empty chats after a restart. The folder state/chat-copies stays behind without a reader and can be removed.

## Conclusion

A chat that is safe on a sleeping computer no longer opens empty. A trial on 31 December 2026 with two pairs of real servers in a closed network, one pair with the change and one without, and only invented chats. One server of each pair was cut off and the other started again. Then four chats were opened, five openings in all. Without the change 0 messages came each time; with it all came, 30 of 30, 31 of 31, 50 of 50 and 100 of 100, in order, none twice, in about half a second. One of the messages had been written shortly before the cut. Cost: fourteen chats were copied in 238 seconds and took 203,761 bytes. In five and a half quiet minutes the pair with the change sent no more over the network than the one without. Not measured: many hundred chats, and a real outage.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. One new timer runs once a minute, and a round that still runs is not doubled. Every fifth round reads the first list page of each other computer, and a round reads at most four chats. When a computer falls silent, up to four reads that were already selected can still run; its chats waiting behind them are dropped until the next list. The same date of a chat does not bring the same read twice, except once an hour where no copy could be kept.

## Evidence pointers

tests/e2e/mobile-native-conversations-alive.test.ts, tests/integration/mobile-native-conversations-gaps.test.ts, tests/integration/telegram-reads-silent-machine.test.ts, tests/unit/backup-manager.test.ts, tests/unit/conversation-peer-pages.test.ts, tests/unit/git-state-own-rules.test.ts. A trial on 31 December 2026 with two pairs of real servers in a closed network, one pair with the change and one without, and only invented chats. One server of each pair was cut off and the other started again. Then four chats were opened, five openings in all. Without the change 0 messages came each time; with it all came, 30 of 30, 31 of 31, 50 of 50 and 100 of 100, in order, none twice, in about half a second. One of the messages had been written shortly before the cut. Cost: fourteen chats were copied in 238 seconds and took 203,761 bytes. In five and a half quiet minutes the pair with the change sent no more over the network than the one without. Not measured: many hundred chats, and a real outage.

## Seen before

- **Searched:** how the list and an opened chat are put together from several computers, what stays in memory, what is replicated already, and what goes into backups and into Git.
- **Reused:** the signed read between the computers, the pages in memory with their rule about silence, the merging of rows, and the check of rights at every read.
- **Not built:** a second store of messages, a copy of pictures, a new way to ask another computer, or a notice to the person.
- **Beside the sign that an agent is working:** that sign is true for seconds. It comes only from a fresh answer, and a copy is written without it.

## Constitution check

The check was run on this record on 31 December 2026, against 113 standards. The run named eight points; all are answered here.

- **Only a computer that may lead keeps copies.** The one that answers the phone and the browser is the one that leads, so a copy elsewhere would be read by nobody. Nothing is lost by it: every message stays on the computer that holds the chat. Older messages and further chats come back with that computer; the record says so under what is left out.
- **Fifty chats, fifty to a hundred messages.** These are the sizes of the pages that the screens already ask for. A longer copy would be fetched again at every new message. A short page is not kept because it would stand in later for a long one.
- **400 files, 32 MB, seven days.** They are a ceiling for the disk and not a judgment about a chat. The trial took 203,761 bytes for fourteen chats, so 400 chats stay far below the 32 MB. A copy older than a week would show an old state as the newest one.
- **Five minutes and four chats a minute.** They keep the cost on the other computer small: the trial found no added traffic in quiet minutes. A fifth changed chat follows in the next minute. A chat that somebody opens is kept at once.
- **No unbounded loop.** One new timer runs once a minute and does nothing while its last round still runs. A computer that is silent is asked for its list once in five minutes. In the round in which it falls silent, up to four chats that were already selected can still be asked for; its chats waiting behind them are dropped until it answers with a list again. There is no faster try. A chat without a copy is read again once an hour at most.
- **Settling.** A chat that changes all the time is read at most once in a round, and the chats of all computers together at most four times a minute. So the work has a fixed upper limit, also when it never rests.
- **The date is a symbol.** Right that a later edit without a new date is not fetched ahead. The copy stands in only while the computer is away, carries its time, and is replaced by the computer's own page as soon as it answers.
- **Live proof.** The trial used real servers and the real routes with invented chats. The look through the phone and the browser is made after the installation in the planned exercise, and the record does not claim it before.

## Second-pass review

**Reviewer:** Identity and Security Levels, a session that did not write the change, read the source with its cases on 31 December 2026 in five rounds, and the joining with the newest version on 1 January 2027.
**Verdict:** CODE PASS on 1 January 2027 on head 5085bc51702fbb2246850aa7b5f05959542ab3d1.

The reading was made on three earlier heads: 5a4fc16c5d8ac6102ead5741b556f73e7ef5d622 is the reviewed source, and the joinings with newer versions were read on ce1708b78307813bb7f7844f55bf1517ffd03a08 and 0c2dae5d0ddc5fc539f5595f966bafa7ea0d4fcc. The own lines of this head are equal to the lines read on the last one, compared by program.

1. Who belongs to the pool when all have answered decides about the page in memory and about the copy on disk. A computer that left shows nothing and is named as missing.
2. A computer that says no, or that has emptied a chat, takes its copies away. A late answer brings nothing back.
3. Rights are decided at every read and never stored.
4. The sign that an agent is working comes only from a fresh answer of the computer that holds the chat. The copy on disk is written without it.
5. The reviewer read the cases and did not run them. The runs are in the numbers of this text.

**Carried again:** on 2 January 2027 the change was put on the newest version. The reviewer had read the joining with the newer chat list on 1 January 2027 on a head with the same own lines: both methods of that file stay, and a computer that refuses also loses its list copy on this disk. The own lines of this head are equal to the lines read there, compared by program.
