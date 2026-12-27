- **Harm:** When the agent could not be reached, reopening a conversation left the reader without messages they had just read.
- **Smallest change:** Reuse the browser’s identity keys and existing database. Keep encrypted text and titles in a separate range and display them in the existing thread.
- **Left out on purpose:** The dashboard must already be open. Loading the site from scratch still needs a connection. This change stores no attachments and adds no server records.

# Side-Effects Review — Group: reopen saved conversations while the dashboard is offline

**Version / slug:** `group-saved-browser-chats`

**Change class:** capability — ladder: not applicable: the browser displays confirmed messages from a chat the reader opened. No model makes a decision.

## Summary of the change

A successful read of an opened thread saves a bounded encrypted copy and its label under the same sign-in. The old database version stays readable. The page checks access again after opening the copy.

## Composition

The single member is upgrades/side-effects/saved-browser-chats.md, with its plain record upgrades/side-effects/saved-browser-chats.eli16.md and its release fragment upgrades/next/saved-browser-chats.md.

## Decision-point inventory

A confirmed missing conversation clears its own saved text. A sign-out or loss of access invalidates the history before erasure. Pending sends keep their own cleanup rules.

## 1. Over-block

When a browser cannot establish the identity or finish an interrupted erase, it withholds saved text and continues the normal online checks.

## 2. Under-block

A remote removal cannot reach a disconnected computer. The local deadline still applies, and a learned refusal hides the copy.

## 3. Level-of-abstraction fit

Simplest sound route: The existing sign-in and approved browser identity still determine access. A local copy cannot approve a device, send a message or mark one read.

## Framework generality

Any approved browser with storage can use the same signed chat reads, regardless of the agent’s engine or messaging service.

## 4. Signal and authority

The server remains the authority for live history and access. The saved copy grants no new rights. See docs/signal-vs-authority.md.

## 4b. Judgment-point check

No judgment is made. No model call is added.

## 5. Interactions

An older tab can keep using the same database version. A late write from an ended session cannot bring its messages back. The live thread keeps its composer and send recovery.

## 6. External surfaces

The conversations page of the dashboard and the shared sign-out paths. No new service address or permission.

## 6b. Operator-surface quality

A saved thread shows its last successful update time. “Offline” appears only when the browser knows it is offline. A failed refresh says “Couldn’t refresh” and offers “Try again”. The saved list names its limits. A person can return to the list even from a chat with no local copy.

## 6c. Delight the user

1. Clear visual hierarchy. Each sender, message and time uses the conversation’s usual type and alignment.
2. One obvious next action. Read the saved messages or choose “Try again” after a failed check.
3. Calm spacing and type. The saved time sits outside the message text.
4. No internal ids or raw formatting. A title leads to the conversation. The copy shows plain text and excludes attachments and controls from the live thread.
5. Phone and computer. A narrow screen shows one conversation with a way back. A wider screen keeps the saved list alongside it.

These examples use invented messages in an already loaded dashboard.

Phone at 390 pixels with the network unavailable.

- Before: upgrades/side-effects/shots/saved-browser-chats/before-390.png

![Before: Phone at 390 pixels](shots/saved-browser-chats/before-390.png)

- After: upgrades/side-effects/shots/saved-browser-chats/after-390.png

![After: Phone at 390 pixels](shots/saved-browser-chats/after-390.png)

Computer at 1280 pixels with the network unavailable.

- Before: upgrades/side-effects/shots/saved-browser-chats/before-1280.png

![Before: Computer at 1280 pixels](shots/saved-browser-chats/before-1280.png)

- After: upgrades/side-effects/shots/saved-browser-chats/after-1280.png

![After: Computer at 1280 pixels](shots/saved-browser-chats/after-1280.png)

## 7. Multi-machine posture

The copy belongs to one browser, host, machine, device, key and sign-in. It never travels to another machine. A computer without a connection learns of a remote removal only when it reconnects.

## 8. Rollback cost

Reverting the change stops displaying saved history. Encrypted rows stay unread in the store until a newer program opens it again or site data is cleared. Older tabs can still open the send queue.

## Conclusion

A reader can reopen saved text in the same loaded dashboard while the agent is unreachable. The cases exercise two identities, a sign-out during a write, an interrupted erase and a writer that opens version one. Browser checks include a conversation whose first status check has yet to answer.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. Sign-out retires the generation and clears the history range. An interrupted cleanup is retried on opening without blocking the send queue.

## Evidence pointers

tests/e2e/web-chat-durable-outbox-alive.test.ts, tests/integration/console-chat-outbox-browser.test.ts, tests/unit/console-chats-page.test.ts, tests/unit/console-lifecycle.test.ts, tests/unit/web-chat-outbox-server.test.ts. The cases exercise two identities, a sign-out during a write, an interrupted erase and a writer that opens version one. Browser checks include a conversation whose first status check has yet to answer.

## Seen before

The pending-send store already encrypts messages awaiting delivery. It does not keep the received replies. A database version change would have prevented a tab running the previous program from opening the queue, so the version stays at one.

## Constitution check

The check was run on this record on 27 December 2026, against 113 standards. The run named three points; all are answered here.

- **Maturation path.** The ladder widens step by step what an agent may decide by itself. Here nothing decides: a page shows a reader the text the same browser has just shown. There is no switch to raise and nothing to try on a few people first. The step after the installation is named: one opening with the network off, on a phone-sized window, by somebody who did not build it.
- **An agent always serves a team.** Who may read a conversation is decided by the server, as before, for owners, members and guests alike. A copy comes only from a page the server has just handed to this sign-in, in this browser. Every copy is bound to that sign-in and to the browser's own key, so a second person who signs in on the same computer does not see it. No share and no role is stored or judged in the browser.
- **Least revelation.** The saved text appears before the server has answered; that is the purpose of the change. When the server refuses, the page hides all saved text at once and erases it. The end of a sign-in, where the sign-in has one, ends the display without a connection. A computer without a connection learns of a removal elsewhere only when it reaches the agent again; the paper and the text for readers both say so, and the reader's words on the page always name when the copy was saved.

## Second-pass review

**Reviewer:** Ladder Operations and Identity, independent of the author.

**Verdict:** CODE PASS on adefcb5dcb0915dfc7a9f4eb7bf1ed86dcfec25e on 27 December 2026. Operations and Identity both read the revised source.

Operations caught a compatibility problem in the first draft. Upgrading the database would have prevented older tabs from saving a send. The revised code keeps the existing version. Its bounded history range excludes both the global and identity records. The reviewers checked the sign-in, generation and two epochs at each write and after decryption. A failed history erase keeps history blocked while pending sends can still open. The next open detects sign-out by an older tab. A missing conversation loses only its own copy. The older writer case checks local admission and readback. It does not establish network delivery.

The first full run found that a removed browser no longer said that it was removed: erasing the history locked the page too early. In the read head only a changed or ended sign-in locks the page. When only the history is erased, the saved text goes and the page stays to explain the removal. Both reviewers read this difference; Identity also ran the changed function with simulated events.

The four pictures were opened by the reviewer from Dashboard Makeover. The reviewer checked before-390.png and before-1280.png and reopened the revised after-390.png and after-1280.png. The Back label is centered on a phone and the control disappears when the list is beside the conversation. The saved time and offline status are readable at both widths.
