# Side-Effects Review — A laptop that sleeps can be left out when conversations move

**Version / slug:** `group-leave-machine-out`
**Change class:** correction — corrects: observed: on 2026-12-25 at 07:05 Pacific the practice log of the automatic move named seven conversations of a laptop that had been silent for 16 minutes — surface: the automatic move of conversations away from a silent machine

- **Harm removed.** When a machine is silent for a while, the machine in charge takes over its conversations. It cannot tell a broken machine from a laptop that comes and goes. On 25 December 2026 at 07:05 its practice log named seven conversations of a laptop that had fallen silent at 06:48; the same log names them on 22, 23 and 24 December too. They would have been answered elsewhere, and they do not go back by themselves. No setting left one machine out, so on our own agent the whole automatic move had to stay in practice mode.
- **Smallest change.** One list in the settings, empty by default. While a machine on it is silent, the automatic move passes over it: it takes nothing from it, opens no case and raises no notice.
- **Left out on purpose.** Telling a laptop from a desktop by itself; moving conversations back when a machine returns; a switch for the list on a page; and the count of machines needed for a majority, in which a machine on the list still counts as before.

## Over-block and under-block

A machine on the list that really breaks keeps its conversations until it returns, somebody moves them by hand, or it is taken off the list. That is the meaning of the list. A machine that is not on the list is treated as before, a sleeping laptop too. The list says nothing about a message that finds its machine silent; what happens to it is unchanged.

## Failure modes

A name on the list that matches no machine has no effect. If the list is missing, it counts as empty. A machine that was removed for good is still emptied, because it never comes back. If a machine is put on the list while a case about it is open, the case and its notice are closed.

## Class-Closure Declaration

`unbounded-self-action`: closure guard, a machine on the list is never emptied while it is silent, held by tests in tests/unit/StaleOwnerReleaseEngine.test.ts.

## Signal vs authority

No new decision and no new permission. See docs/signal-vs-authority.md.

## Multi-machine posture

The setting is read on the machine in charge, so it belongs on every machine that may take charge. It counts from the next start of the server there. It takes effect on a machine when that machine is updated.

## Team posture

There is no new permission.

## Rollback cost

Revert the commit. Nothing is stored differently.

## Seen before

- **Searched:** the history of the automatic move, its design record and open changes that touch the same file.
- **Found:** conversations of the app are already never moved by themselves, and a machine that was removed for good is emptied at once.
- **Differs:** the first goes by the kind of conversation, the second by a machine that never returns. This one goes by a machine that always returns.

## Constitutional review

One run on this record on 25 December 2026, completed, one possible finding.

- **The User Experience Is the Product.** Right about the price, and chosen: if a machine on the list really breaks, its conversations wait until it returns, somebody moves them by hand, or it is taken off the list. Two things limit it. The list is empty until the owner names a machine, so nobody gets this by surprise. And a message that arrives meanwhile is kept and recorded as "held while its conversation owner was unreachable", which this change does not touch. The other choice is worse for a laptop: its conversations would move every time it is closed, and would not come back.

## Second-pass review

**Reviewer:** Ladder Operations, which did not write the change (notes 599dbdbb and 7b1cf41e)

**Verdict:** Operations, code read 25 December, PASS, on the final code. By reading.

**simplestRobustRoute:** one list and one check in the round that already exists; no second program and no new state.

1. Repaired after the reading: the first form released only a revoked machine that was on the list. One that is simply gone from the registry would have kept its conversations for ever. Both kinds are now released.
2. Asking whether a machine is gone for good before a case is opened changes nothing: the answer reads only the registry, the records and its own memory of absence.
3. The count for a majority is unchanged; a machine on the list still counts there, so the move can only do less.

## Framework generality

The change is framework-agnostic: it is about machines and has no branch on claude-code, codex-cli or gemini-cli.
