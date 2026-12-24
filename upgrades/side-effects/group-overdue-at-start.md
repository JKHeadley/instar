An action item whose date has passed is only counted on the dashboard, by a job every four hours; the sessions that could finish it never see which one it is.
A session now sees at its start the items whose date passed in the last 7 days; a critical one, or one marked `fast-track`, until it is closed.
Left out: the backlog of older items, any change to the four-hourly job, a setting, and a message to a person.

# Slipped action items at the start of a session

**Change class:** capability — ladder: not applicable: one read-only page and one block in the session-start text, both stay silent when nothing has slipped, no switch

## Summary of the change

Tier 1. The smaller form of #5039 by Dawn, whose page, session-start block and tests it keeps. `EvolutionManager.getSessionBrief()` collects open action items with a date and renders the text. `GET /evolution/session-brief` returns it. The session-start script prints it. New against #5039: an item that is neither critical nor tagged `fast-track` appears only for 7 days after its date, the page returns at most 20 rows, and a reason is cut after 200 characters and then ends in "…".

## Decision-point inventory

One: does this item appear at the start of a session. Yes when it is open, has a date, and either carries the tag, or is critical and slipped, or slipped at most 7 days ago.

## 1. Over-block

Nothing is blocked. An ordinary item leaves the block after 7 days although it is still open. The four-hourly job still counts it and the page of all overdue items still lists it, and the last line of the block names that page.

## 1b. Simplest robust route

Showing every overdue item would need no limit in days, but on one agent it is 1,568 items, and every session would open with the same rows. A setting for the days would be one more thing to keep right. The tag already exists as free text on every item.

## 2. Under-block

An item without a date never appears; another part of the server asks for those. A long title is not cut.

## 3. Level-of-abstraction fit

The text is made on the server, so that both copies of the script print the same.

## 4. Signal vs authority compliance

Under docs/signal-vs-authority.md the block is a signal. It closes nothing and stops nothing.

## 4b. Judgment-point check

No judgment by a model is added. The rule compares dates and a tag.

## 5. Interactions

The script waits at most 5 seconds for the page, as for its other blocks, and prints nothing when the server does not answer. The four-hourly job reads its own page, which does not change. The block adds at most twelve lines to a session.

## 6. External surfaces

One new read-only page behind the same key as its neighbours. Titles and reasons are written by the agent's own sessions and jobs and are printed as one line each.

## 6b. Operator-surface quality

No screen changes and no message is sent to a person.

## 6c. Delight the user

A promise that slipped is seen by the next session instead of by nobody.

## 7. Multi-machine posture

Each machine shows its own list of action items, as the page of overdue items does.

## 8. Rollback cost

A revert. Nothing is stored; the update writes the script again.

## Self-action

None is added. The block is read once at a session start.

## Related work

#5039 is the first form of this change and is closed in its favour. `UndatedActionResurfacer` asks for the action items that have no date; it is not changed.

## Seen before

No earlier change shows dated action items to a session. The active commitments stand in the same script and are the pattern for this block.

## Class-Closure Declaration

unbounded-self-action: not applicable, a read at a session start without a loop, timer or retry.

## Tests

Unit: who appears and who does not, on both sides of the 7 days, with and without the tag, a critical one on both sides of its date, 25 items with 20 rows and a whole count, a reason of exactly 200 and one of 5,000 characters. Integration: the page over HTTP, also without the evolution system. End to end: the page on the real server with its key, an item that is still there after a restart and gone once closed, and the real script printing it.

## Constitution check

One run at 10:29 Pacific on 24 December on the side-effects record and the patch, by the session for constitutional alignment, 112 standards, seven advisory findings. Two led to a change of the code.

- **"Never Silently Cut the Data a Decision Depends On", 200 characters:** taken. A cut reason now ends in "…", and the item itself holds the whole text.
- **"Judgment Within Floors", seven days:** taken. The four-hourly job gives only a count, so after a week nobody would name a critical item. A critical item now stays until it is closed. The seven days hold for all others; on the agent that was measured they separate 5 items from 1,568.
- **"Judgment Within Floors", five and twenty rows:** the headline gives the whole count and the last line names the page with all items.
- **"No Manual Work", the tag:** no tag is needed for an item that has slipped. It is only needed to see an item before its date.
- **"Always a Multi-Machine Entity":** each machine keeps its own action items today, on every page about them. The block shows the same list as those pages.
- **"Verify the State, Not Its Symbol":** the page gives the number of open items with a date, which tells an empty list from one that could never fill. At a session start the block stays silent when the server does not answer, like the other blocks of that script.
- **"An Instar Agent Always Serves a Team":** the items are the agent's own work list and are readable today by every session with the same key. No person is shown them.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author, 10:28 on 24 December. It had read #5039 before and asked for the three limits. It passed the code of this form and wanted no change to it: against #5039 only the limits and the texts that describe them differ, the counts are taken before the cut to 20 rows, and the new cases stand on both sides of the 7 days. At 10:31 it read the second draft (critical items stay, a cut reason ends in "…", the text about the four-hourly job corrected) and passed it too. It did not run the types.
