# Upgrade Guide — vNEXT

<!-- bump: minor -->

## What Changed

The Chief of Staff can hand a clearly measurable technical done item to the project's own agent instead of asking the owner to confirm it. Every item stays with the owner by default. An item moves only when all of these hold: a session in another conversation classified it as technical and recorded an agreeing review, the Chief of Staff's own session designated it, and one plain notice with a one-tap restore was confirmed delivered in the owner's conversation. A personal or unclear item never moves.

While agents measure an item, the project does not ask the owner about it. An overdue measurement goes back to the project's own session. An item still open past its expected date is named once in the daily note. The Projects page shows the condition, the newest evidence and a "This is my decision" button. Finish and Confirm-done are refused when the evidence changed since the owner saw it. Nothing closes a project except the owner's tap.

New routes under `/chief-of-staff/projects/KEY/items/ITEM/`: `classify`, `review`, `designate`, `move-notice`, `agent-report` and `restore`.

**Known limit.** The server records which conversation reviewed a move. It does not prove the reviewer was independent, because all sessions of one agent share one account and key. The earlier requirement for an installed proof of independence is not met. The safeguards are the delivered notice, the Projects page and the one-tap restore.

## What to Tell Your User

- **Fewer false "looks done" asks:** "When a project still needs a measurement, like seven clean days in a row, I keep measuring it instead of asking you to confirm it. I tell you once when I take an item over, and one tap gives it back to you."

## Summary of New Capabilities

| Capability | How to Use |
|-----------|-----------|
| Agents measure technical done items | Automatic once the Chief of Staff designates an item and your notice arrives |
| Take an item back | Tap the link in the notice, or "This is my decision" on the Projects page |
