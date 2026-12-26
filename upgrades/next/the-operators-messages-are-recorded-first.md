# Your decisions are noted also on a busy day

<!-- bump: patch -->

## What Changed

The recorder that notes what the operator decides no longer makes the operator's messages share the daily token budget with the agent's own messages, and does not skip them under quota pressure. The limit of 30 messages a minute stays for everybody. A note bound to the operator's message leaves the live list only when a newer word replaces or withdraws it. The full recovery text stays near 40,000 characters: messages that do not fit whole appear as one line each.

## What to Tell Your User

I now note what you decide also on days when I write a lot myself, and I do not drop it because it is old.

## Summary of New Capabilities

None. This is a correction.

## Evidence

Measured in one long conversation on 25 December 2026: for about 128 messages of the operator since 14 December, about two of three, the recorder had not started. New cases stand in `tests/unit/context-layer-user-corpus.test.ts`, `tests/unit/context-layer-anchor-ledger.test.ts` and `tests/unit/context-layer-standing-packet.test.ts`.
