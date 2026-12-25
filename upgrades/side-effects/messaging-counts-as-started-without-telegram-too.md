# Messaging counts as started without Telegram too: side effects

**Change class:** correction — corrects: observed: two reports (3cc948ae of 22 December and 86191799 of 24 December 2026) that a server shows messaging as not started, still true for agents that use another channel than Telegram — surface: src/commands/server.ts

Tier 1. Runtime file: src/commands/server.ts. Test file: tests/unit/boot-readiness.test.ts.

- **Harm removed.** An agent that uses WhatsApp, Slack or iMessage and no Telegram shows for ever that messaging has not started, although it works. The regular check then reports a fault that does not exist.
- **Smallest change.** After the three other channels have been started, one line notes that messaging has started, if at least one of them did.
- **Left out on purpose.** Both ways for Telegram, the overall state of the server, and the question whether a channel is connected at this moment.
- **Over-block and under-block.** None known.
- **Failure.** If no channel starts, the note is missing as before, and that is right.
- **Does the server wait?** No.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each machine notes its own start; a machine on standby runs the same lines.
- **External surfaces.** The list of started parts shows messaging as ready.
- **Rollback.** Revert the commit. No migration or state repair.

## Seen before

- **Searched:** every place that notes a finished start, the repair of last week for Telegram, and open changes in the same file.
- **Found:** the note exists and is set for Telegram in two places. For the other channels it was never set.
- **Differs:** the existing note is used, nothing new is stored.

## Constitution check

One completed run, 112 standards, one possible point. It is answered here; the code stays.

- **Is the repair proven?** The reviewer of the code ran no tests; the tests run separately, and both results stand in this record before the change is sealed. Without the change the new case fails, with it the case runs the very line from the source for each channel alone and for none. No real agent with only Slack or WhatsApp was started for this.

## Framework generality

No difference between claude-code, codex-cli and gemini-cli.
