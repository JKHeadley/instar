# Chats of another computer open with their messages while it is away, also after a restart here: side effects

**Change class:** correction — corrects: observed: in a trial with two servers of one invented agent, after one was cut off and the other had started again, four of its chats opened empty in all five tries — surface: the chat list and the opened chat on a computer that answers for the others

Tier 1. Runtime file: src/core/BackupManager.ts, src/core/GitStateManager.ts, src/server/AgentServer.ts, src/server/conversationKnownRows.ts, src/server/conversationPageCopies.ts, src/server/conversationPeerPages.ts, src/server/conversationReadAhead.ts, src/server/mobileConversationRoutes.ts, src/server/routes.ts. Test file: tests/e2e/mobile-native-conversations-alive.test.ts, tests/integration/mobile-native-conversations-gaps.test.ts, tests/integration/telegram-reads-silent-machine.test.ts, tests/unit/backup-manager.test.ts, tests/unit/conversation-peer-pages.test.ts, tests/unit/git-state-own-rules.test.ts.

- **Harm removed.** One agent can run on several computers, and each holds the chats that it works on. If one of them is asleep or cut off and another has started again since, the chats of the first open empty on the phone and in the browser, and are missing from the list. Nothing is lost, but the person sees an empty conversation. In a trial with two servers of an invented agent four chats opened empty in five of five tries.
- **Smallest change.** The answers that the other computers give anyway are kept in a small folder: one file for each chat and one for the list. They are used only when the other computer is silent and memory holds nothing newer. Once in five minutes the first page of the list is read, and then those chats in which something new was written.
- **Left out on purpose.** Only Telegram chats; conversations of the app have a store of their own on every computer. A copy holds the newest messages, fifty to a hundred for each chat, and no pictures or files. The list holds fifty chats for each computer. Where the connection for phones is switched off, as it is at first on every agent, nothing is taken ahead: there only a chat that was opened before is at hand. No new page and no new setting.
- **Over-block and under-block.** Nothing is refused that was shown before. A chat of a silent computer is shown instead of an empty one.
- **Failure.** A full disk, a failed write or a broken file costs the copy and never the read: the answer is then the one of today. A chat that has no copy because of it is read again after an hour. A computer that is silent is asked again at the next round of five minutes.
- **Does the server wait?** No reader waits for a copy to be taken. An opened chat waits for the silent computer as long as it did before.
- **Layer and authority.** None added. A copy is no proof and no right; it is shown as what the other computer said, with the time. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Only a computer that may lead keeps copies. One that is set to watch only keeps none, and removes those it had when it starts. A computer that leaves the agent takes its copies with it at the next round.
- **External surfaces.** No page changes. The list and an opened chat show rows that were missing before. An opened chat names the computer that is away as before. The list marks itself as incomplete and says that this computer is still awaited and how old its rows are, the same as it does today for rows from memory.
- **Rollback.** Reverting the change brings back the empty chats after a restart. The folder state/chat-copies stays behind without a reader and can be removed.
- LIVE: on with the installation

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

## Framework generality

Nothing here depends on the program that runs the agent's sessions. No model is asked.
