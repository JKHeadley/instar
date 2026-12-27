# Reopen saved conversations while the dashboard is offline: side effects

**Change class:** capability — ladder: not applicable: the browser displays confirmed messages from a chat the reader opened. No model makes a decision.

Tier 1. Runtime file: dashboard/console/chat-outbox.js, dashboard/console/chats.js, dashboard/console/console.js, dashboard/console/files.js, dashboard/console/outbox-runner.js, dashboard/console/saved-chats.js, dashboard/docs/doc-page.js, dashboard/index.html, dashboard/maturation/app.js, src/data/awareness/web-chat-durable-outbox.md, docs/design/screens.json. Test file: tests/e2e/web-chat-durable-outbox-alive.test.ts, tests/integration/console-chat-outbox-browser.test.ts, tests/unit/console-chats-page.test.ts, tests/unit/console-lifecycle.test.ts, tests/unit/web-chat-outbox-server.test.ts.

- **Harm removed.** When the agent could not be reached, reopening a conversation left the reader without messages they had just read.
- **Smallest change.** Reuse the browser’s identity keys and existing database. Keep encrypted text and titles in a separate range and display them in the existing thread.
- **Left out on purpose.** The dashboard must already be open. Loading the site from scratch still needs a connection. This change stores no attachments and adds no server records.
- **Over-block and under-block.** The saved list covers only chats this browser has opened and can still identify for this sign-in.
- **Failure.** When storage is full or unavailable the signed live path still runs. An incomplete answer cannot overwrite the saved copy. A confirmed empty page clears that conversation.
- **Does the server wait?** The server does no extra work. Local reading and the ordinary request start independently. The reader can see the saved messages while the agent is still answering.
- **Layer and authority.** The server remains the authority for live history and access. The saved copy grants no new rights. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The copy belongs to one browser, host, machine, device, key and sign-in. It never travels to another machine. A computer without a connection learns of a remote removal only when it reconnects.
- **External surfaces.** The conversations page of the dashboard and the shared sign-out paths. No new service address or permission.
- **Rollback.** Reverting the change stops displaying saved history. Encrypted rows stay unread in the store until a newer program opens it again or site data is cleared. Older tabs can still open the send queue.
- LIVE: on with the installation for an already loaded dashboard that has the updated page

## Seen before

The pending-send store already encrypts messages awaiting delivery. It does not keep the received replies. A database version change would have prevented a tab running the previous program from opening the queue, so the version stays at one.

## Constitution check

The check was run on this record on 27 December 2026, against 113 standards. The run named three points; all are answered here.

- **Maturation path.** The ladder widens step by step what an agent may decide by itself. Here nothing decides: a page shows a reader the text the same browser has just shown. There is no switch to raise and nothing to try on a few people first. The step after the installation is named: one opening with the network off, on a phone-sized window, by somebody who did not build it.
- **An agent always serves a team.** Who may read a conversation is decided by the server, as before, for owners, members and guests alike. A copy comes only from a page the server has just handed to this sign-in, in this browser. Every copy is bound to that sign-in and to the browser's own key, so a second person who signs in on the same computer does not see it. No share and no role is stored or judged in the browser.
- **Least revelation.** The saved text appears before the server has answered; that is the purpose of the change. When the server refuses, the page hides all saved text at once and erases it. The end of a sign-in, where the sign-in has one, ends the display without a connection. A computer without a connection learns of a removal elsewhere only when it reaches the agent again; the paper and the text for readers both say so, and the reader's words on the page always name when the copy was saved.

## Framework generality

Any approved browser with storage can use the same signed chat reads, regardless of the agent’s engine or messaging service.
