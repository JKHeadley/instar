- **Harm:** Quiet mode stores notices instead of sending them, and that is wanted. One kind of notice is different: a line about an outage, which nobody else can tell. Until now only the word of the watchdog about another agent was let through. A line of the server itself about its own machines was stored, without an error.
- **Smallest change:** A short list of whole ids says which lines of the server are about an outage. Such a line passes the same places as the word of the watchdog. It must also carry a mark that only code of the server can set.
- **Left out on purpose:** Nothing raises one of these lines yet; the two changes that do so follow. The limit of three such notices in ten minutes stays and is shared with the watchdog. A line that the limit held back must be raised again by its author.

# Side-Effects Review — Group: a line about an outage can reach the owner in quiet mode

**Version / slug:** `group-own-outage-lines-may-go-out`

**Change class:** correction — corrects: observed: a line of the server about an outage would only have been stored where quiet mode is on; the review of two changes in work found it and failing tests show it. — surface: whether such a line reaches the owner.

## Summary of the change

The own outage lines of the server may go out in quiet mode.

## Composition

The single member is upgrades/side-effects/own-outage-lines-may-go-out.md, with its plain record upgrades/side-effects/own-outage-lines-may-go-out.eli16.md and its release fragment upgrades/next/own-outage-lines-may-go-out.md.

## Decision-point inventory

The list compares whole ids. The mark is set by code of the server only. The own choice of the owner always wins.

## 1. Over-block

None. Nothing is refused.

## 2. Under-block

A line whose author forgets the mark is stored without an error. Each author therefore keeps one test through the real message adapter.

## 3. Level-of-abstraction fit

Simplest sound route: The question stands where the one about the watchdog stood, in one function that six places ask.

## Framework generality

The server decides it, the same for every framework an agent runs on.

## 4. Signal and authority

No authority changes. The list and the mark decide only whether a line is sent or stored. See docs/signal-vs-authority.md. See docs/signal-vs-authority.md.

## 4b. Judgment-point check

No judgment is made. No model call is added.

## 5. Interactions

The check of the watchdog is unchanged. A text posted on top of a real line takes the mark away and is stored.

## 6. External surfaces

None yet. Later one line in the message hub.

## 7. Multi-machine posture

The machine that raises the line decides it from its own settings, as before.

## 8. Rollback cost

Reverting stores these lines again. Two added fields in the store stay unread.

## Conclusion

The way is open for two lines and for nothing else. After the installation the number of sent attention items must be as before, because nobody raises one of the new lines yet. With the first change that does, the exercise must bring exactly one line.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. A line closes with its outage, and then the next one can be sent.

## Evidence pointers

tests/integration/fixed-health-alert-route.test.ts. After the installation the number of sent attention items must be as before, because nobody raises one of the new lines yet. With the first change that does, the exercise must bring exactly one line.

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

## Second-pass review

**Reviewer:** Ladder Operations, a session that did not write the change, read the whole difference on 27 December 2026. No Security Stalls, also not an author, read the places that decide whether a notice is sent.

**Verdict:** CODE PASS on 27 December 2026 on head 1e0eca58bdc61b8edc53389acdd0eee66586a6ed

1. Whole ids are compared, never their beginning. The id that is in use today stays an ordinary notice.
2. The mark can only be set by code of the server. A text posted from outside cannot carry it.
3. The mark that a line was sent is set only after it was taken, is kept over a restart, and goes away with the next outage.
4. The watchdog and every other notice are handled as before, and an owner who chose quiet gets none.
