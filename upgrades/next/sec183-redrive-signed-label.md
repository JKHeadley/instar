<!-- bump: patch -->

## What Changed

Sometimes an agent writes into a Telegram conversation through its person's own account. Instar recognizes those messages when they arrive and marks them as written by an agent, so the session does not treat them as the person's own instructions.

The never-silent feature can move a stuck conversation to another engine. When it does, it sends the messages still waiting for an answer into the new session. Until now that re-send dropped the "written by agent" mark. A waiting message an agent had written arrived in the new session looking like the person's own words, with more authority than it should have.

The waiting-message record now keeps the mark. It is set where the message arrives, or from the same check when the message is logged, and never from the message's wording. When the conversation moves, the waiting messages reach the new session framed as agent-written, the same way they were framed the first time. Instar's own "why this is late" instruction stays outside that frame. If any waiting message was agent-written, the whole batch is framed that way. Treating a person's message as an agent's costs it some authority, which is safe. The opposite was the problem.

## What to Tell Your User

Nothing to do. The engine move is switched off everywhere today. This fix removes one of the things that had to be fixed before it can be switched on.

## Summary of New Capabilities

- None; this is a security correction to the never-silent engine move.

## Evidence

New unit tests cover four cases: a signed waiting message re-sent after a move arrives framed as agent-written; the label arrives before or after the message is logged; mixed batches are labelled as a whole; and a batch with no signed message is re-sent exactly as before. The focused tests passed on the Mac Mini on 9 Dec 2026 (screen msec183).
