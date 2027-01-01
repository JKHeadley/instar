- **Harm:** An agent could leave a started card on the open board after its work moved into a plan. Someone could take the same task a second time.
- **Smallest change:** The existing archive request accepts a destination alongside the reason. An eligible internal card leaves the open board and keeps its history.
- **Left out on purpose:** No automatic cleanup of old cards, new approval, completion, message or pickup. A written plan or proof cannot be verified by the board.

# Side-Effects Review — Group: a work card can show where the work went

**Version / slug:** `group-where-the-work-is-recorded`

**Change class:** capability — ladder: not applicable: An explicit request records where one card belongs. There is no new autonomous decision or default behavior to graduate.

## Summary of the change

The service checks the agent, card history, separate assignment and link records, destination and computer reports. It rechecks the card inside the journal append. Replay preserves evidence and lets a later personal decision take precedence.

## Composition

The single member is upgrades/side-effects/where-the-work-is-recorded.md, with its plain record upgrades/side-effects/where-the-work-is-recorded.eli16.md and its release fragment upgrades/next/where-the-work-is-recorded.md.

## Decision-point inventory

A person’s edit or current personal ownership prevents withdrawal. An agent link alone does not. A destination must be different from the source. A referenced card must still hold the work or record its completion.

## 1. Over-block

An offline computer without a suitable report delays use of a destination even if it has already updated.

## 2. Under-block

A handover or dependency from another computer that arrives after the card was put away does not bring it back by itself. A person can restore the card. A written reference may describe a plan that later changes.

## 3. Level-of-abstraction fit

Simplest sound route: The service checks the live board before writing. The record reader keeps the destination with the withdrawal. The web page displays the result.

## Framework generality

The board uses the same card records and rules for each agent framework.

## 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

## 4b. Judgment-point check

No judgment is made. No model call is added.

## 5. Interactions

Ordinary withdrawal still works for untouched internal work that never started. A previous handoff can now require a destination. A person’s approval arriving later overrides the agent withdrawal. A handover or dependency from another computer that arrives after the card was put away does not bring it back by itself. A person can restore the card.

## 6. External surfaces

The opened web card, the board projection, the journal and the existing archive request change together.

## 6b. Operator-surface quality

The opened card says “The agent put this card away” and gives the reason. A written destination stays plain text. “Open the card that records the work” leads to a linked card.

## 6c. Delight the user

I compared all eight pictures in Chrome at 390 by 844 and 1280 by 728 using invented cards. The two earlier views at each width are identical because the old archive has no destination. The dim background notice is from a simulated server with no response for the separate needs panel.

1. The card title stays first. A quiet heading introduces the reason and the destination.
2. The plan wraps in full. A linked card has a readable label instead of an internal identifier.
3. Restore remains visible on the first screen. The checklist moves down to make room for the explanation.
4. The link measured 44 pixels high at both widths. Each click opened the intended card without writing to the board.
5. Neither view overflowed. A separate check preserved the normal close note. No physical phone or live card was used.

A written plan at 390 pixels

- Before: upgrades/side-effects/shots/where-the-work-is-recorded/before-plan-390.png

![Before: A written plan at 390](shots/where-the-work-is-recorded/before-plan-390.png)

- After: upgrades/side-effects/shots/where-the-work-is-recorded/after-plan-390.png

![After: A written plan at 390](shots/where-the-work-is-recorded/after-plan-390.png)

Another card at 390 pixels

- Before: upgrades/side-effects/shots/where-the-work-is-recorded/before-link-390.png

![Before: Another card at 390](shots/where-the-work-is-recorded/before-link-390.png)

- After: upgrades/side-effects/shots/where-the-work-is-recorded/after-link-390.png

![After: Another card at 390](shots/where-the-work-is-recorded/after-link-390.png)

A written plan at 1280 pixels

- Before: upgrades/side-effects/shots/where-the-work-is-recorded/before-plan-1280.png

![Before: A written plan at 1280](shots/where-the-work-is-recorded/before-plan-1280.png)

- After: upgrades/side-effects/shots/where-the-work-is-recorded/after-plan-1280.png

![After: A written plan at 1280](shots/where-the-work-is-recorded/after-plan-1280.png)

Another card at 1280 pixels

- Before: upgrades/side-effects/shots/where-the-work-is-recorded/before-link-1280.png

![Before: Another card at 1280](shots/where-the-work-is-recorded/before-link-1280.png)

- After: upgrades/side-effects/shots/where-the-work-is-recorded/after-link-1280.png

![After: Another card at 1280](shots/where-the-work-is-recorded/after-link-1280.png)

## 7. Multi-machine posture

Every other computer in the group must run a compatible release and report both reader capabilities before the agent can put away work with a destination. This includes a sleeping laptop. A version number alone cannot establish support for destinations.

## 8. Rollback cost

Stop new filings with destinations. Retain a compatible reader for existing records. Older readers may put cards back on the board. Check replay and the evidence before resuming.

## Conclusion

The card leaves the active list without losing evidence or granting permission to do anything else. Compare the old and new behavior for the same card. Count refused writes, read the evidence after replay and restore, and check the destination from the opened card.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. One request affects one card. No automatic retries or chain of withdrawals start from this record.

## Evidence pointers

tests/e2e/agent-work-cards-alive.test.ts, tests/integration/work-board-routes.test.ts, tests/unit/work-card-agent-withdraw.test.ts. Compare the old and new behavior for the same card. Count refused writes, read the evidence after replay and restore, and check the destination from the opened card.

## Seen before

- Open the archived card to see why the agent put it away and where to find the work. A card destination is a link. A plan or proof appears as text.

## Constitution check

One completed run on January 1, 2027 at 02:06 Pacific checked 113 standards and raised four questions.

1. Maturation Path. The new field records where one explicitly selected card belongs. It adds no autonomous decision, default cleanup, timer or rollout switch. Reader compatibility governs when the field may be written. The first use should be a single reversible filing with evidence checked after replay.
2. Judgment Within Floors. The board already protects any personal edit. Leaving out assignments and links because the board stores them separately allowed an agent to put away work someone had just assigned. The new cases cover this specific loss of control. No text interpretation can establish that the person meant to give up that control. A person can still close the card directly.
3. Computer compatibility. Both flags have a role for every destination. An older reader can reject the archive of a started card and return it to the open list, creating a second opportunity to take the same work. Both a written plan and a card reference use that same archive record. The ordinary path still asks only for ordinary support.
4. Team access. The card projection exposes the destination, its link and the expanded summary only to the agent or owner. Other readers do not get a destination in the withdrawal history. Opening a referenced card uses the usual card read with its own access check. The reason remains visible to readers of the source card, so it must be appropriate for them.

## Second-pass review

**Reviewer:** Jobs and Projects, independent of the authors.

**Verdict:** PASS on the code at 484d6eaf8ee664408d270b59ace0219f4c300107 on January 1, 2027. The reviewer confirmed the destination link uses the same tap target and closes the sheet like the neighboring card links. The reviewer read the changes and did not run the tests.

1. The reviewer found that assignments and links were indexed separately from the card history. The revised check reads personal edits and the current assignment before either kind of withdrawal, again at the point of writing.
2. A person who opened and edited a card may now get the more specific refusal that someone acted on it. Both refusals leave the card in place.
3. A handover from another computer that arrives after the card was put away does not bring it back by itself. A person can bring the card back.
4. The ordinary path also gets stricter. An internal card previously handed over can need a destination even if it looks unstarted.
5. All computers must report support before a withdrawal with a destination, including a laptop returning from sleep.

Jobs and Projects approved all eight pictures on January 1, 2027 at 390 and 1280 pixels. The old card showed only “Closed”. The revised card explains why the agent put it away and shows a plan or a link. Restore and Remove for good stay visible. No number or overflow appeared. The reviewer read the interaction log and did not operate the page. The captures show the dark theme in a desktop browser.

Pictures opened by Jobs and Projects on January 1, 2027:
before-plan-390.png, after-plan-390.png, before-link-390.png, after-link-390.png,
before-plan-1280.png, after-plan-1280.png, before-link-1280.png, after-link-1280.png.
