# Restored wishes stand in the text after a compaction

<!-- bump: patch -->

## What Changed

The second text after a compaction (the operator's lasting words) now also holds messages restored from a recovery file (`origin: imported`), when they carry a lasting mark, their stored sender is the operator, they were not forwarded, and the ledger does not call them replaced or withdrawn. Such a line says "(restored from an older record)". The lines are ordered by the time of the message, then by row number. Label (`recovered`) and authority (`none`) of a restored message do not change, and it stays out of the short and the full packet.

A line that holds only chosen passages of a message now shows `…` where something before, between or after them is left out. Everything but white space and the full stop that ends a sentence counts as left out. Neighbouring passages stand as in the message, in its order. The heading explains the sign.

## What to Tell Your User

If older messages of yours were restored and marked as lasting, I now have those wishes in front of me after a long conversation is condensed. I also see where I have only a part of what you wrote.

## Summary of New Capabilities

None. The program does not mark restored messages by itself.

## Evidence

On copies of real conversations nearly all listed decisions stand in the text; before, most were missing. The case in `tests/integration/context-layer-standing-packet.test.ts` runs through the real store and wiring. The sign is covered in `tests/unit/context-layer-user-corpus.test.ts` (full stop, question mark, minus sign, a point before a word, quotation marks, neighbouring and overlapping passages) and `tests/unit/standing-packet-hook.test.ts`.
