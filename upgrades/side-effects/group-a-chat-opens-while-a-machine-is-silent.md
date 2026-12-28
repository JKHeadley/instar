- **Harm:** The topic list and the opening of a Telegram chat ask every machine of the agent and wait for the slowest one, up to two seconds each time. While one machine is silent, every single opening costs the full two seconds.
- **Smallest change:** both reads use the part that the chat list already has: the last good page of each machine is kept in memory, stands in for a machine that is late, and is renewed in the background.
- **Left out on purpose:** scrolling back, the rest of a cut message, reads of one machine alone, and the checks of access, origin and signatures. When all machines answer in time, the answer is the same as today.

# Side-Effects Review — Group: a chat and the topic list open while another machine is silent

**Version / slug:** `group-a-chat-opens-while-a-machine-is-silent`

**Change class:** correction — corrects: observed: on 27 December 2026 the topic list and the opening of a Telegram chat over all machines waited the full two seconds at every read while one machine gave no answer — surface: the topic list and the newest page of a Telegram chat over all machines

## Summary of the change

routes.ts holds one ConversationPeerPages for the topic lists and one for the chat pages. The topic read puts what a machine says now before what one said last; the machine that serves Telegram keeps the last word on names, and a page from the time when a machine served counts for that only while no machine is known to serve now. The chat read splits the single request out of the loop and uses it in the old way for older messages and with the memory for the newest page. Both build the answer on copies of the rows. conversationPeerPages.ts now also holds the two small fields for the apps, which the chat list used until now from its own file.

## Composition

The single member is upgrades/side-effects/a-chat-opens-while-a-machine-is-silent.md, with its plain record upgrades/side-effects/a-chat-opens-while-a-machine-is-silent.eli16.md and its release fragment upgrades/next/a-chat-opens-while-a-machine-is-silent.md.

## Decision-point inventory

One, by fixed rules, the same as for the chat list: was a machine silent or did it answer? A time limit, no connection and a server error of the 5xx kind are silence. No model is asked.

## 1. Over-block

Nothing is refused by this change. A machine that refuses a read loses its remembered pages, so its rows are missing as they are today.

## 2. Under-block

A message deleted or a topic renamed on a silent machine is seen only when it answers. A chat that was never opened since the start still waits, twice at most two seconds, then less than half a second.

## 3. Level-of-abstraction fit

Simplest sound route: the server, because the apps already installed get faster without an update.

## Framework generality

No framework difference. The server reads Telegram topics and messages for the apps; whether a session runs on claude-code, codex-cli, gemini-cli or another framework plays no part.

## 4. Signal and authority

None is added. The right to a chat is checked at the start of every read, before the memory is asked, and the topic list is cut to the topics of the person at the end of every read. See docs/signal-vs-authority.md.

## 4b. Judgment-point check

No model takes part.

## 5. Interactions

The installed Mac and iPhone apps replace the messages on the screen by an answer that names no missing machine. For a chat every machine that is not fresh is therefore named, also when its remembered rows are shown. In the topic list a machine that is only late, with its remembered names in the answer, is not named, as in the chat list. One difference from the agreed form for the apps: it waits half a second for a machine with a remembered page, and a chat waits up to two seconds, because an app of today reads an open chat only every 30 seconds and would show the newest message that much later. The memory of the chat list and of these two reads are separate; each counts for itself how long a machine has been silent.

## 6. External surfaces

GET /telegram/topics and GET /telegram/topics/N/messages, both with scope=pool. Apps of today see their present fields only. An app that adds waiting=1 also gets pool.waiting and, while a machine is still answering, pool.readAgainMs.

## 7. Multi-machine posture

Each machine keeps its own memory of the others, only while it runs. Nothing is copied between machines, and a row still names the machine that sent it.

## 8. Rollback cost

Revert the commit. There is no file, no setting and no stored state to clean up.

## Conclusion

A silent machine no longer holds up the opening of a chat or the topic list. Every check of access runs as before, and older messages still come from the machines themselves. At most one running request for each machine and question. The memory holds at most 16 topic lists and 32 chat pages, each kind up to 4 MB; the page used longest ago goes first. A request in the background ends after ten seconds, also when the signed way never finishes.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. The late answer renews the page by itself. A request that never ends is ended after ten seconds. Pages of a machine that left the group are dropped at the next read.

## Evidence pointers

tests/integration/telegram-reads-silent-machine.test.ts, tests/integration/team-access-guards.test.ts, tests/integration/telegram-issue-topics-route.test.ts, tests/unit/conversation-peer-deadline.test.ts, tests/e2e/verified-topic-names-lifecycle.test.ts. At most one running request for each machine and question. The memory holds at most 16 topic lists and 32 chat pages, each kind up to 4 MB; the page used longest ago goes first. A request in the background ends after ten seconds, also when the signed way never finishes.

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

## Second-pass review

**Reviewer:** Ladder Operations, a session that did not write the change, read the code on 27 December 2026.

**Verdict:** PASS

1. Rights are asked before the memory, and the topic list is cut to the topics of the person at the end of every read.
2. Rows are copied at every read; nothing writes into a remembered page. The key of a page holds the chat, the limit and the form of the answer.
3. Scrolling back never uses the memory. A request in the background ends after ten seconds.
4. The reader asked how often a machine that is only busy would be shown as late. It was measured, and the first draft was changed because of it: for a chat, a machine that answered last time is waited for up to two seconds, as before. Only a machine that was silent is not waited for.
5. The topic list keeps the shorter wait of half a second. The first list after a long pause can come from an older page; that is written down under the limits. To be looked at after the installation: how often the topic list comes from a remembered page.
6. The difference after the first pass was read again, and the pass holds.
