- **Harm:** an agent that uses WhatsApp, Slack or iMessage and no Telegram shows for ever that messaging has not started, although it works. The regular check then reports a fault that does not exist.
- **Smallest change:** after the three other channels have been started, one line notes that messaging has started, if at least one of them did.
- **Left out on purpose:** both ways for Telegram, the overall state of the server, and the question whether a channel is connected at this moment.

# Side-Effects Review — Group: messaging counts as started without Telegram too

**Version / slug:** `group-messaging-counts-as-started-without-telegram-too`

**Change class:** correction — corrects: observed: two reports (3cc948ae of 22 December and 86191799 of 24 December 2026) that a server shows messaging as not started, still true for agents that use another channel than Telegram — surface: src/commands/server.ts

## Summary of the change

bootReadiness marks messaging after the WhatsApp, Slack and iMessage initialisers when Telegram is absent and one adapter survived. Tier 1, one statement.

## Composition

The single member is upgrades/side-effects/messaging-counts-as-started-without-telegram-too.md, with its plain record upgrades/side-effects/messaging-counts-as-started-without-telegram-too.eli16.md and its release fragment upgrades/next/messaging-counts-as-started-without-telegram-too.md.

## Decision-point inventory

None added.

## 1. Over-block

None. Nothing is blocked.

## 2. Under-block

A channel that started and later lost its connection still counts as started. The connection is reported elsewhere.

## 3. Level-of-abstraction fit

Simplest sound route: only the start of the server knows which channels it has started.

## Framework generality

No difference between claude-code, codex-cli and gemini-cli.

## 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

## 4b. Judgment-point check

No judgment is made. No model call is added.

## 5. Interactions

Three other changes of the day touch the same file in other places; all were joined without a common line and land one after the other.

## 6. External surfaces

The list of started parts shows messaging as ready.

## 7. Multi-machine posture

Each machine notes its own start; a machine on standby runs the same lines.

## 8. Rollback cost

Revert the commit. No migration or state repair.

## Conclusion

The list tells the truth for every channel. Two reports in one week, and one each from an agent with Slack and one with WhatsApp.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. It adds no loop.

## Evidence pointers

tests/unit/boot-readiness.test.ts. Two reports in one week, and one each from an agent with Slack and one with WhatsApp.

## Seen before

- **Searched:** every place that notes a finished start, the repair of last week for Telegram, and open changes in the same file.
- **Found:** the note exists and is set for Telegram in two places. For the other channels it was never set.
- **Differs:** the existing note is used, nothing new is stored.

## Constitution check

One completed run, 112 standards, one possible point. It is answered here; the code stays.

- **Is the repair proven?** The reviewer of the code ran no tests; the tests run separately, and both results stand in this record before the change is sealed. Without the change the new case fails, with it the case runs the very line from the source for each channel alone and for none. No real agent with only Slack or WhatsApp was started for this.

## Second-pass review

**Reviewer:** Increasing Throughput, a separate session that did not write the code. The builder found the gap and proposed the solution.

**Verdict:** PASS on the code, on 25 December 2026, by reading. It ran no tests.

1. Each of the three starts clears its channel when it fails, and the new line stands after all three.
2. With Telegram the line does nothing; its two old notes stay the only ones there.
3. The overall state of the server is worked out from other facts, so a degraded server does not become healthy by this.
4. The test runs the very line from the source with each channel alone and with none.
