# A chat and the topic list open while another machine is silent: side effects

**Change class:** correction — corrects: observed: on 27 December 2026 the topic list and the opening of a Telegram chat over all machines waited the full two seconds at every read while one machine gave no answer — surface: the topic list and the newest page of a Telegram chat over all machines

Tier 1. Runtime file: src/server/routes.ts, src/server/conversationPeerPages.ts, src/server/conversationPeerDeadline.ts, src/server/mobileConversationRoutes.ts. Test file: tests/integration/telegram-reads-silent-machine.test.ts, tests/integration/team-access-guards.test.ts, tests/integration/telegram-issue-topics-route.test.ts, tests/unit/conversation-peer-deadline.test.ts, tests/e2e/verified-topic-names-lifecycle.test.ts.

- **Harm removed.** The topic list and the opening of a Telegram chat ask every machine of the agent and wait for the slowest one, up to two seconds each time. While one machine is silent, every single opening costs the full two seconds.
- **Smallest change.** Both reads use the part that the chat list already has: the last good page of each machine is kept in memory, stands in for a machine that is late, and is renewed in the background.
- **Left out on purpose.** Scrolling back, the rest of a cut message, reads of one machine alone, and the checks of access, origin and signatures. When all machines answer in time, the answer is the same as today.
- **Over-block and under-block.** Over-block: none, nothing is refused. Under-block: a remembered page can be up to 24 hours old while its machine is silent. The first topic list after a long pause can come from such a page without naming a machine that is only late to an app that does not send waiting=1; a topic made meanwhile is missing in that one read.
- **Failure.** Any error of a request counts as silence or as a refusal and never stops the answer. Without a remembered page the machine is named as missing, exactly as before.
- **Does the server wait?** Yes, and never longer than before. For a chat, a machine that answered last time is waited for as long as before, up to two seconds, so that its newest message is there at once. For the topic list it is half a second. A machine that was silent and has a remembered page is not waited for at all.
- **Layer and authority.** None is added. The right to a chat is checked at the start of every read, before the memory is asked, and the topic list is cut to the topics of the person at the end of every read. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each machine keeps its own memory of the others, only while it runs. Nothing is copied between machines, and a row still names the machine that sent it.
- **External surfaces.** GET /telegram/topics and GET /telegram/topics/N/messages, both with scope=pool. Apps of today see their present fields only. An app that adds waiting=1 also gets pool.waiting and, while a machine is still answering, pool.readAgainMs.
- **Rollback.** Revert the commit. There is no file, no setting and no stored state to clean up.
- LIVE: on with the installation

## Seen before

- **Searched:** every read of these two addresses in the server, the browser page and the apps, all tests that call them, and the shared part for the chat list.
- **Found:** the shared part keeps one page for each machine and question and knows nothing about lists. It fits both reads, so nothing is built a second time. The time limit for reading a chat was a fixed number; it now takes a limit, because the request in the background may run longer.
- **Not a repeat:** no part of the program keeps topic names or messages of another machine for these reads.
- **Honest limit:** tested with a second small server over HTTP, not between real machines. To be looked at after the installation: ten reads before and after.

## Constitution check

One completed run on 27 December 2026 at 16:08 Pacific, 113 standards, seven possible points:

- **16 lists, 32 pages, 4 MB (Judgment Within Floors):** the limits hold the memory small and never decide what may be seen. 32 pages are eight chats over four other machines. A page dropped too early costs one ordinary wait, as today.
- **Ten seconds (Judgment Within Floors):** the number comes from the shared part of the chat list. It is five times today's limit, so answers that were thrown away until now are kept. A machine that needs longer is named as missing, as today.
- **Several requests at a time (Bounded Blast Radius):** one for each machine and opened chat, ended after ten seconds. After two requests without an answer the machine itself is asked at growing distance, whatever chat is opened. Requests start only when somebody opens a chat.
- **Asks a silent machine again and again (Capacity Safety):** the distance grows from two to thirty seconds and ends with the first answer. Before, every single read asked. There are never more requests than reads.
- **Remembered names look current (Verify the State, Not Its Symbol):** an app that knows the new field is told every machine that is late, and the time of its names. Apps of today take an empty list of failed machines as complete, so a machine is named there whenever its names are missing or it was silent. The rule is the same as for the chat list. For messages the stricter form holds: every late machine is named, and a machine that answered last time is waited for up to two seconds, as today, so that a busy one is not shown as late.
- **Not proven between real machines (Live-User-Channel Proof Before Done):** correct, and the record says so. The real routes run with a second server over HTTP. The time on the installed version can only be measured after the installation.
- **The look afterwards (No Deferrals):** it is entered in the list of looks owed after an installation with an owner: ten reads before and after, with one machine silent.

## Framework generality

No framework difference. The server reads Telegram topics and messages for the apps; whether a session runs on claude-code, codex-cli, gemini-cli or another framework plays no part.
