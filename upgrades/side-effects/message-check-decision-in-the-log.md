# The check of outgoing messages leaves its decision in the log, without the message: side effects

**Change class:** correction — corrects: observed: read on a running server on 27 December 2026, the lines in which the check of outgoing messages writes down what it decided were not in the log file of the server — surface: the log line of the check of outgoing messages

Tier 1. Runtime file: src/server/routes.ts. Test file: tests/integration/telegram-reply-answered-before.test.ts, tests/e2e/answered-before-alive.test.ts.

- **Harm removed.** Before an agent's message goes to a person, a check decides whether it goes out, goes out with a hint or is held. Each decision is written down in one line. That line was written past the log file, so it was gone with the next start of the server. Whoever wanted to know which rule held a message found nothing. The line also held the first eighty characters of the message.
- **Smallest change.** The line is written the way every other line of the server is, so it stands in the log file. The first characters of the message are taken out of it. In their place stands a short fingerprint, by which two lines about the same message can be recognised without its words.
- **Left out on purpose.** What the check decides, its rules and its hints stay as they are. The separate record for measuring the quality of the check stays too.
- **Over-block and under-block.** Somebody who wants to read the message itself has to look into the conversation. That is on purpose.
- **Failure.** If the line cannot be written, the message goes its way as before.
- **Does the server wait?** No. It is the same line, written to another place, and one short sum over the text.
- **Layer and authority.** No right and no decision is changed. The line is a record only. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each machine writes the decisions it made itself into its own log. Who can read that log is not changed: whoever has the machine of the agent, not the members of a team.
- **External surfaces.** No page and no message is changed.
- **Rollback.** Reverting puts the line back beside the log and the first characters back into it. Nothing stored changes.
- LIVE: on with the installation

## Seen before

- **Searched:** every place that writes a line of this check, and what the server copies into its log file.
- **Who calls it:** the route through which every checked message goes, once for each decision.
- **Reused:** the line itself and the server's log. Nothing new is stored.

## Constitution check

The check was run on this record on 27 December 2026, against 113 standards. The run named two points; all are answered here.

- **No deferrals.** Kept. The case through the real route shows the line and that the text of the message is not in it. The look after the installation repeats this on a running server; it has an owner and a day outside this record.
- **A team.** Answered in the text. The log lies on the agent's own machine, and no page shows it to members. The change takes words of a message out of the line; the fingerprint in their place says only that two lines were about the same text.

## Framework generality

The same for every framework: the check runs in the server.
