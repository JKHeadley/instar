# Send and next: answer open questions one after the other: side effects

**Change class:** capability — ladder: not applicable: one button on a page the person taps, nothing acts by itself and there is no level of trust to climb

Tier 1. Runtime file: dashboard/console/chats.js, dashboard/console/chats-model.js, dashboard/console/needs-strip.js. Test file: tests/unit/console-chats-page.test.ts.

- **Harm removed.** Whoever has several open questions answers one, goes back to the list, looks for the next and opens it. The page also gave no sign whether the answer had arrived before one went away.
- **Smallest change.** In the Inbox view an open question gets one more button above the field: "Send and next", or "Send and return" for the last one. The page moves on only when the answer was delivered.
- **Left out on purpose.** The ordinary Send stays and does not leave the conversation. The list of questions, its order and the way a message is sent and saved stay as they are.
- **Over-block and under-block.** Over-block: if two links point to the same conversation in an unclear way, the button does not appear and only Send is there. Under-block: none.
- **Failure.** On a refusal the text and the place stay. On an unknown delivery the page says so and sends nothing more by itself.
- **Does the server wait?** No.
- **Layer and authority.** None beyond the page. The button sends what the person wrote, once, and changes the address in the browser. It approves and closes no question. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The order comes from the list this browser shows, which covers all machines the page can read. Nothing is stored on a server.
- **External surfaces.** In the Inbox view, above the field of an open question: one line that names the next conversation, and one button over the full width. The ordinary Send is drawn quiet beside it.
- **Rollback.** Revert the commit. No stored data changes.
- LIVE: on with the installation.

## Seen before

- **Searched:** the page, the list of open questions, the saved messages, and earlier changes.
- **Found:** the list of questions already hands its links to the page, in the order shown; the saved messages already report whether one was accepted.
- **Not a repeat:** main has no such button; seven new cases show it.
- **Honest limit:** shown in a real browser with invented answers, not on a live agent yet.

## Constitution check

One completed run, 113 standards, three possible points, answered here; the code stays.

- **"Not applicable" on the ladder.** The ladder is for abilities that act by themselves and earn more trust step by step. This button sends one answer that a person has just written, when that person taps it, as Send already does. It decides nothing, so there is nothing to be promoted. That a tap is needed is not used as an excuse for something that otherwise acts alone: there is no such part.
- **Nothing is counted.** Right, and the record says so. Whether an answer was delivered is not left to impression: each answer has its own state on the page (sending, delivered, refused, not known), and the cases check each of them. How often the button is used is not measured; we do not claim that it saves time.
- **Whose question is shown.** The words of a question come from the same answer of the server that fills the "Needs you" list on this page, after the same choice of rows. Whoever does not get a question there does not get its words here either. No new request is made and no conversation is opened to find a name.

## Framework generality

The page speaks with the server, not with a framework. It is the same for sessions of claude-code, codex-cli, gemini-cli or another framework.
