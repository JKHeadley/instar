# A receipt to a verified partner no longer asks the owner: side effects

**Change class:** correction — corrects: observed: report 182dc373 of 24 December 2026 that three receipts to a partner were held for approval on 23 December, though an ordinary message to the same partner was let through — surface: src/server/routes.ts, src/threadline/requiredAckService.ts

Tier 1. Runtime file: src/server/routes.ts, src/threadline/requiredAckService.ts. Test file: tests/integration/threadline-standing-send-routes.test.ts.

- **Harm removed.** The agent may write to a verified partner agent without asking. But when it only confirmed that a message was dealt with, the owner was asked. The confirmation waited, and the partner did not know whether the work had been seen.
- **Smallest change.** If every message in the receipt comes from one and the same verified partner, and an ordinary message to that partner would be let through now, the receipt is let through too.
- **Left out on purpose.** Sending, the rules of pairing, stored approvals and every other action. All unclear cases ask the owner as before.
- **Over-block and under-block.** A receipt is now refused if its partner is blocked or the thread belongs to somebody else, also after a yes. This is intended.
- **Failure.** If the pairing alone is lost in the second between the gate and the sending, without a block, this one receipt still goes out. Closing that gap would need several more files, and the reviewer for security accepted it.
- **Does the server wait?** No.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each machine looks into its own record of received messages. If a message is not known there, the owner is asked as before.
- **External surfaces.** Nothing new is shown. One question less.
- **Rollback.** Revert the commit. No migration or state repair.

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

## Framework generality

No difference between claude-code, codex-cli and gemini-cli.
