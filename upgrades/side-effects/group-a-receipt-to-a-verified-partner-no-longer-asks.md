- **Harm:** the agent may write to a verified partner agent without asking. But when it only confirmed that a message was dealt with, the owner was asked. The confirmation waited, and the partner did not know whether the work had been seen.
- **Smallest change:** if every message in the receipt comes from one and the same verified partner, and an ordinary message to that partner would be let through now, the receipt is let through too.
- **Left out on purpose:** sending, the rules of pairing, stored approvals and every other action. All unclear cases ask the owner as before.

# Side-Effects Review — Group: a receipt to a verified partner no longer asks the owner

**Version / slug:** `group-a-receipt-to-a-verified-partner-no-longer-asks`

**Change class:** correction — corrects: observed: report 182dc373 of 24 December 2026 that three receipts to a partner were held for approval on 23 December, though an ordinary message to the same partner was let through — surface: src/server/routes.ts, src/threadline/requiredAckService.ts

## Summary of the change

/operations/evaluate resolves every ackRef of threadline_ack to its stored watch. Only if all belong to one mutually verified peer, each has a stored thread and pairedChat admits the summary on each, it proceeds. acceptSessionAck checks the whole batch for a blocked partner before the first write. Tier 1.

## Composition

The single member is upgrades/side-effects/a-receipt-to-a-verified-partner-no-longer-asks.md, with its plain record upgrades/side-effects/a-receipt-to-a-verified-partner-no-longer-asks.eli16.md and its release fragment upgrades/next/a-receipt-to-a-verified-partner-no-longer-asks.md.

## Decision-point inventory

None added.

## 1. Over-block

A blocked partner or a foreign thread now stops the whole receipt before anything is queued, also after a yes. That includes a thread that is now recorded for another identity of the partner; an ordinary message is refused there in the same way.

## 2. Under-block

A pairing lost in the moment between gate and queue is not noticed.

## 3. Level-of-abstraction fit

Simplest sound route: the gate that already decides on ordinary messages to a partner, and the one place that writes receipts.

## Framework generality

No difference between claude-code, codex-cli and gemini-cli.

## 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

## 4b. Judgment-point check

No judgment is made. No model call is added.

## 5. Interactions

S850 changes routes.ts in other lines; the two join cleanly.

## 6. External surfaces

Nothing new is shown. One question less.

## 7. Multi-machine posture

Each machine looks into its own record of received messages. If a message is not known there, the owner is asked as before.

## 8. Rollback cost

Revert the commit. No migration or state repair.

## Conclusion

A receipt follows the rule for messages. Three receipts held on one day, 23 December. How often it happens in all was not counted.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. It adds no loop. One more small effect: a session that belongs to one partner can no longer confirm the message of another partner through the general route. Until now only the reply route held that.

## Evidence pointers

tests/integration/threadline-standing-send-routes.test.ts. Three receipts held on one day, 23 December. How often it happens in all was not counted.

## Seen before

- **Searched:** the gate for messages between agents, the rule for ordinary messages to a verified partner, the receipt service, and open changes in the same files.
- **Found:** the rule for messages exists and fits. A receipt never reached it, because it names no partner, only the messages it confirms.
- **Differs:** the server looks up the partner of each message itself and then asks the existing rule. No second rule.

## Constitution check

One completed run, 112 standards, four possible points. All are answered here; the code stays.

- **Why fifty entries?** The limit is not new. The receipt service has always read at most fifty entries of one call and leaves out the rest. If a longer list were let through, the gate would have judged entries that are then never sent. A longer list is not refused; it asks the owner as before.
- **Each machine looks into its own record.** The messages of a conversation are recorded on the machine that received them. If another machine is asked, it does not know them and asks the owner, as before this change. It never lets through more than the first machine would.
- **Not counted how often it happens.** The report names three held receipts on one day. The gate already writes down each of its decisions, so held receipts can be counted afterwards.
- **Is the repair proven?** The reviewer of the code ran no tests; the tests run separately on another machine, without and with the repair, and both results stand in this record before the change is sealed.

## Second-pass review

**Reviewer:** Increasing Throughput, a separate session that did not write the code. It decided one point of the form (a second look instead of a proof that is carried along) and asked for one correction, so Ladder Operations reads the change independently.

**Verdict:** PASS on the code, on 25 December 2026, by reading. It ran no tests.

1. The partner is read from the stored record of each message, never from the call. The record is written once and its partner is never changed.
2. The full list is checked before anything is cut or filtered: a broken entry, an unknown one or more than fifty lead to the question to the owner.
3. The exception for a reply to the latest message is not used here, and a mere known contact is not enough. It must be a pairing confirmed by both sides.
4. The first version refused every new contact, because the lowest level is where all begin. That was corrected: they ask as before, and an approved receipt goes out.
5. The second look happens for all entries before the first is written, so a blocked partner at the end of the list leaves nothing half done.
