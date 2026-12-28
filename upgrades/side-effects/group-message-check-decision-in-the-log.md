- **Harm:** Before an agent's message goes to a person, a check decides whether it goes out, goes out with a hint or is held. Each decision is written down in one line. That line was written past the log file, so it was gone with the next start of the server. Whoever wanted to know which rule held a message found nothing. The line also held the first eighty characters of the message.
- **Smallest change:** The line is written the way every other line of the server is, so it stands in the log file. The first characters of the message are taken out of it. In their place stands a short fingerprint, by which two lines about the same message can be recognised without its words.
- **Left out on purpose:** What the check decides, its rules and its hints stay as they are. The separate record for measuring the quality of the check stays too.

# Side-Effects Review — Group: the check of outgoing messages leaves its decision in the log, without the message

**Version / slug:** `group-message-check-decision-in-the-log`

**Change class:** correction — corrects: observed: read on a running server on 27 December 2026, the lines in which the check of outgoing messages writes down what it decided were not in the log file of the server — surface: the log line of the check of outgoing messages

## Summary of the change

It can be read afterwards what the check decided, and the message itself is not in the log.

## Composition

The single member is upgrades/side-effects/message-check-decision-in-the-log.md, with its plain record upgrades/side-effects/message-check-decision-in-the-log.eli16.md and its release fragment upgrades/next/message-check-decision-in-the-log.md.

## Decision-point inventory

None is new. The check decides as before; only its line goes to another place.

## 1. Over-block

None.

## 2. Under-block

The log file is turned over when it is full, so very old decisions are gone, as for every line of the server.

## 3. Level-of-abstraction fit

Simplest sound route: The line is changed where it is written, and nowhere else.

## Framework generality

The same for every framework: the check runs in the server.

## 4. Signal and authority

No right and no decision is changed. The line is a record only. See docs/signal-vs-authority.md.

## 4b. Judgment-point check

No judgment is made. No model call is added.

## 5. Interactions

The look at how often a message is held can now read the log instead of asking for a separate record.

## 6. External surfaces

No page and no message is changed.

## 7. Multi-machine posture

Each machine writes the decisions it made itself into its own log. Who can read that log is not changed: whoever has the machine of the agent, not the members of a team.

## 8. Rollback cost

Reverting puts the line back beside the log and the first characters back into it. Nothing stored changes.

## Conclusion

A decision that is written down can be found, and it does not repeat what it was about. To be looked at after the installation: one held or hinted message has its line in the log of the server, and the text of the message is not in that line.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. The lines go with the log file, as all others.

## Evidence pointers

tests/integration/telegram-reply-answered-before.test.ts, tests/e2e/answered-before-alive.test.ts. To be looked at after the installation: one held or hinted message has its line in the log of the server, and the text of the message is not in that line.

## Seen before

- **Searched:** every place that writes a line of this check, and what the server copies into its log file.
- **Who calls it:** the route through which every checked message goes, once for each decision.
- **Reused:** the line itself and the server's log. Nothing new is stored.

## Constitution check

The check was run on this record on 27 December 2026, against 113 standards. The run named two points; all are answered here.

- **No deferrals.** Kept. The case through the real route shows the line and that the text of the message is not in it. The look after the installation repeats this on a running server; it has an owner and a day outside this record.
- **A team.** Answered in the text. The log lies on the agent's own machine, and no page shows it to members. The change takes words of a message out of the line; the fingerprint in their place says only that two lines were about the same text.

## Second-pass review

**Reviewer:** No Security Stalls, a session that did not write the change, read the whole code on 27 December 2026.

**Verdict:** CODE PASS on 28 December 2026 on head c107bde2338d82127dc61291bcbbfff2e5b6d7f4. The code was read on 376f36e7; since then only the comment above the function was corrected, as the reviewer asked, and one test now expects both lines that the check has always written for a held message.

1. The first characters of the message are out of the line, and a short sum stands in their place. Checked.
2. Every caller goes through this one function. Checked.
3. The reason a sender gives for going past a hint stays in the line, up to 120 characters. The record says so and does not claim more.
