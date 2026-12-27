# Side-Effects Review — A Stop of Merging and Held Changes Move With the Lead

**Version / slug:** `group-stops-move-with-lead`
**Change class:** correction — corrects: observed: on 26 December 2026 a reading of the change that lets a reserve machine lead the test line showed that this machine would land changes although merging had been stopped, or a change held, on the machine that led before; the journal rows were on its disk and nothing read them — surface: the merge gate asks the record of the last leader once after a change of lead

## What this change holds

Harm. Somebody stops all merging, or holds one change back, on the main machine. Then that machine fails and the reserve takes over. The reserve knew nothing of the stop and would have merged. Every stop was already written into the journal both machines share, for exactly this case; only the reading was never connected.
Smallest change. The leading machine writes one short row every two minutes: I lead, this many stops and holds are in force. Whoever takes the lead carries over the rows of the machine that led last, once, into its own list, and the existing gate does the rest. A reserve that cannot tell lands nothing and says why.
Left out. No new setting, no new route, no new kind of record. A mark in the title of a change is taken off only by the machine that set it. Moves to the front do not go along. A stop set in the last seconds before a machine dies, or while only the reserve is off, can be missed.

## Decision points

Whether a machine that has just taken the lead may land changes, and which stops and holds count for it.

## Over-block and under-block

A reserve that was cut off from the main machine for more than about ten minutes before it took over lands nothing until that machine is back or the owner taps the button. A machine with a source folder, a single machine, and rows of machines that did not lead last are never held by this. A hold that was released on the main machine in its last half minute can stay on the reserve; it is listed there as held and is released there by hand.

## Failure modes

No row, a damaged row, a missing row or an old one: a reserve lands nothing and says which. A machine with a source folder keeps its own list and only records what it could not read. On a tie between two machines the stop wins. If a held change cannot be held on the new leader, nothing lands there until it can, or until somebody settles it by hand.

## 6b. Operator-surface quality

1. Leads with the primary action: yes. When a reserve cannot tell whether merging was stopped, the card with the button "Turn auto-merge back on" stands first on the Development page, on the first screen at 390 x 844 and at 1280 x 728.
2. Zero raw internals: yes. The card says "Auto-merging waits: this computer took over from another one and cannot tell whether merging had been stopped. If you did not stop it, turn it back on." The internal reason stays in the signed-in status.
3. Destructive actions de-emphasized: nothing destructive is added. The button is the existing one and asks for the PIN as before.
4. Plain language and phone width: read at 390 pixels; nothing runs off the side.

## 6c. Delight the user

Before this change the page said "Nothing here needs you." in this state, while nothing could merge. Now it says what waits, why, and what one tap does.

1. Clear visual hierarchy: the headline "Automatic merging is stopped." comes first, then one card.
2. One obvious next action: one full-size button with its whole label.
3. Calm spacing and type: the existing card, unchanged.
4. No internal ids or raw formatting: plain words only.
5. Polish matched across surfaces: the Needs-you list shows the headline and opens this page; the reason stands here. The apps show this page; no app of ours changes.

The pictures show the page with invented answers, in Chrome on 26 December 2026. They show no live dashboard and no physical phone.

Phone, 390 wide, a reserve that cannot tell

- Before: upgrades/side-effects/shots/stops-move-with-lead/before-390.png
- After: upgrades/side-effects/shots/stops-move-with-lead/after-390.png

Computer, 1280 wide, the same state

- Before: upgrades/side-effects/shots/stops-move-with-lead/before-1280.png
- After: upgrades/side-effects/shots/stops-move-with-lead/after-1280.png

## Self-action

The leader writes one row every two minutes, about 700 a day, into a journal file that is limited and rotated already. The owner gets at most one message per change of lead, only from a reserve, only after ten minutes, and it is taken back when settled.

## Class-Closure Declaration

`claim-vs-evidence`: closure guard (ratchet, `tests/unit/merge-lead-handover.test.ts`). The store said that a machine taking the lead reads the same stops, while the server gave it an empty reader. The cases run two machines whose journal rows are carried from one to the other.

## Signal vs authority

The gate reads rows that machines wrote about their own stops, compares lease epochs and counts, and never reads meaning from text. Taking a stop over adds a stop; it never permits a merge. A stop ends only by a clearing row with a higher lease epoch, or by the ways that exist today.

## Multi-machine posture

pool-wide BY DESIGN for stops of merging and held changes: they travel in the shared guard-latch journal and count for the machine that leads. machine-local BY DESIGN: the note which machine led before, because it is the view of one machine on a change of lead. Front marks and the queue stay with their machine as before. No person sees or may do more or less; turning merging back on still needs the PIN of the owner.

## Team posture

There is no new permission.

## Rollback cost

Reinstall the previous version on both machines. The added rows in the shared journal are ignored by it, and the small file about the last change of lead is no longer read.

## Seen before

- **Searched:** the latch store and its journal kind, every reader of that journal, the queue controls and their notice after a change of lead, the exercise of 26 December, and the dashboard page that turns merging back on.
- **Found:** the store was written for this case and names it in its head; the server gave it an empty list of foreign rows and called the reading a follow-up. The plan for the queue controls said that holds stay behind.
- **Differs:** the rows are not merged for ever, as that plan had meant, but carried over once per change of lead, so that an old stop on a machine that is gone stops nobody.

## Constitutional review

One run on 26 December 2026, 113 standards, eight findings. The fifth one led to a repair.

- **A stop of the last seconds can be missed (Rule 2).** True for a row that had not crossed when the leader died, and for a stop set while only the reserve was off, if the leader then dies before the reserve is back. No reserve can know what never reached it. When the old leader returns, even as a standby, it writes its state once and the stop counts from then on. A stop that must hold in every case is also put into the title of the change, which every machine reads.
- **Matching counts do not prove the present state (Verify the State).** The counts prove only that no older row is missing. A stop written after the last view has its own row and counts as soon as it has crossed. What has not crossed is the case above.
- **A machine with a source folder goes on without the record of the reserve (95).** Chosen on purpose. It keeps its own list and every hold in a title. The other way round, one damaged file of a helper would stop the whole line. It is written into the audit and shown in the signed-in status.
- **Two minutes and fifteen minutes (Judgment Within Floors).** The view comes every two minutes. A reserve took the lead 2:55 after the main machine fell silent in the exercise of 26 December. Fifteen minutes leave room for that and for a slow link, and not for hours. The limit only decides between landing and waiting; an old but complete record also ends the wait when its machine returns.
- **After several changes of lead a stop could be forgotten (93).** For known stops this is not so: each leader writes the stops it carries over into its own record, so they go from the first to the second to the third. But the check found a real gap beside it: a reserve that did not know the stops landed nothing and still wrote "none" into its record. Repaired: it signs that record "unsure", and the next machine then does not know either. Four cases with three machines.
- **Team.** The card, its reason and the message go where the existing stop card and its notices go today: to the signed-in owner of the agent. Members get no new view and no new right.
- **The PIN (Owner Needs Only a Phone).** The button and its check are the existing ones; this change adds only the reason for which it appears. It is needed only if the first machine does not come back.
- **Self-heal before notify (88).** The repair by itself is the first machine coming back, or its rows arriving late; both are looked at every half minute, before and after the message. The message goes out after ten minutes of waiting and is taken back when settled.

## Second-pass review

**simplestRobustRoute** Outcome: whoever leads keeps to a stop and to a held change. Failure prevented: a reserve merges although merging was stopped. The simpler route, reading all rows of all machines at every check, needs no new part, but an old stop on a removed laptop would then stop the line for ever, and silence would look like permission. Guard: cases with two and three machines, and three damaged versions in which the rules are taken out.

**Reviewer:** Ladder Operations, who did not write this change, read every line and every case on 26 December 2026: passed. It asked for two repairs, both made: the title mark goes together with the hold, and a refused hold that was settled by hand no longer blocks. Pictures looked at by Ladder Operations: before-390.png, after-390.png, before-1280.png, after-1280.png. Before, the headline said that nothing needs the owner; after, one card with its reason and one button stands on the first screen at both sizes. Two more readers: Increasing Throughput asked for the way in which the first machine settles the question by coming back, and Constitutional Alignment found that a machine coming back could report "nothing held" before it had read its own list. That is repaired. Its last point, a hold released in the final half minute that can stay on the reserve, fails to the safe side and is written down as a known limit.
