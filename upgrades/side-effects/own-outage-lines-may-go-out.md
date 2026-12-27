# A line about an outage can reach the owner in quiet mode: side effects

**Change class:** correction — corrects: observed: a line of the server about an outage would only have been stored where quiet mode is on; the review of two changes in work found it and failing tests show it. — surface: whether such a line reaches the owner.

Tier 1. Runtime file: src/messaging/attentionHubPolicy.ts, src/messaging/TelegramAdapter.ts. Test file: tests/integration/fixed-health-alert-route.test.ts.

- **Harm removed.** Quiet mode stores notices instead of sending them, and that is wanted. One kind of notice is different: a line about an outage, which nobody else can tell. Until now only the word of the watchdog about another agent was let through. A line of the server itself about its own machines was stored, without an error.
- **Smallest change.** A short list of whole ids says which lines of the server are about an outage. Such a line passes the same places as the word of the watchdog. It must also carry a mark that only code of the server can set.
- **Left out on purpose.** Nothing raises one of these lines yet; the two changes that do so follow. The limit of three such notices in ten minutes stays and is shared with the watchdog. A line that the limit held back must be raised again by its author.
- **Over-block and under-block.** Nothing is blocked.
- **Failure.** If a line cannot be sent, it stays stored, as before.
- **Does the server wait?** No. Nothing waits for a line.
- **Layer and authority.** No authority changes. The list and the mark decide only whether a line is sent or stored. See docs/signal-vs-authority.md. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The machine that raises the line decides it from its own settings, as before.
- **External surfaces.** None yet. Later one line in the message hub.
- **Rollback.** Reverting stores these lines again. Two added fields in the store stay unread.
- LIVE: on with the installation

## Seen before

- **Searched:** every place that decides whether an attention item is sent or stored.
- **Found:** the way for the watchdog exists: six places ask one question.
- **Changed:** the same six places ask a question that also covers the lines on the list.

## Constitution check

The check was run on this record on 27 December 2026, against 113 standards. The run named four points; all are answered here.

- **Judgment within floors.** The limit of three such notices in ten minutes is not new and not changed here. It protects the person from a flood when one cause brings many lines. A line over the limit is not lost: it stays on the list, reads as not yet sent, and can go out when the ten minutes are over.
- **No manual work.** Right that an author could forget the mark. Then the line is stored as before, so nothing gets worse. Each author keeps one test through the real message adapter with quiet mode on, and that test fails when the mark is missing.
- **Accepted intake must drain.** The state of a line can be read: sent, stored, or not yet sent. An author looks again at a regular pace while its outage lasts and raises a line that was not yet sent. Here the shared part answers that question rightly also after a restart, which it did not before.
- **No deferrals.** This change is whole by itself: the list, the mark and the tests. The changes that raise the lines are written and have their own records.

## Framework generality

The server decides it, the same for every framework an agent runs on.
