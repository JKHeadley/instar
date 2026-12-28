# Measured done items, explained simply

## The problem

The Chief of Staff tracks each project against a short "done" list. Some items it can check from records, like "this pull request is merged". Others need judgement. Today, every judgement item goes to the owner as soon as the checkable items pass, and the owner sees "looks done and needs your OK".

Two projects reached the owner this way even though they are not done:

- Agent Management still needs 7 clean days in a row, and it has 0.
- Threadline still needs a live retest with Scout, and no verified record of that retest was found.

Both are measurable technical work, so they belong with the agents.

The stored project definitions cannot tell technical work apart from a personal decision, because both are written the same way. So no single agent may decide on its own that an item is "technical": that could keep a real decision away from the owner.

## The fix

1. **The Chief decides which items are technical, with a second opinion on record.** The Chief may move an item to the agents only when it is clearly measurable technical work. It must write down why, and a different agent must record that it agrees. A personal or unclear item never moves, even when it is the project's only one. The Chief gives the item one measurable condition and a date by which it should be measured. Only the project's own agent can report on it.
2. **Nothing leaves the owner's list until the owner has been told.** For each item it moves, the Chief sends the owner one plain line in the owner's conversation. The line names the item, says why it moved, and carries a one-tap restore. One plain message may name several items, each with its own restore link; the link shows which item was told. The item stays on the owner's list until that exact message is confirmed delivered. A failed or old message never moves anything, and a restore always wins, whatever order things arrive in.
3. **Personal decisions always stay visible.** If the owner still has items to decide on a project, the card says "needs your decision" and names only those items. It never says "looks done" while agents are still measuring something. A project with no assigned item keeps today's card exactly.
4. **Every item is in exactly one state:**
   - the owner's decision;
   - checked by the owner;
   - measured done, with evidence;
   - being measured;
   - overdue.

   An overdue item goes back to the project's own agent as a request to measure again. If it does not get through, it is tried again with growing gaps, up to five tries for one deadline, counting the tries that machine has on record. If Echo's machines cannot share records for more than 15 minutes, a few extra tries are possible. They are harmless. It never goes to the owner as if it were a decision. If an item is still unresolved past its date, the owner's daily note mentions it once.
5. **Old or late reports don't count.** Every report names the exact assignment and project version it was about. One that arrives after a change, a reopen or a veto is refused.
6. **"Met" is evidence, not closure.**
   - A project where **every** item was measured done shows "Complete by measurement" on its project page, with the evidence one tap away. Nothing asks the owner, and nothing closes it. The owner may close it with one tap, or leave it open.
   - A project that also holds a personal decision still needs the owner's explicit OK. One tap covers every measured item, with its evidence shown. If the evidence changed since the page was loaded, the tap is refused, so the owner always confirms what they saw.
7. **The owner can always take an item back.** Each project's page lists what agents are measuring, with a "This is my decision" button, and the same tap is in the Chief's notice. One tap returns the item to the owner at once, and the restore holds even if the project is reopened.

## How the server knows which session is calling

Each of these steps belongs to one conversation, so the server has to know who is calling. An ordinary session sends the id and the name the server gave it at launch. The server checks that this session is really running and looks up its conversation in its own records. A session with a limited audience is recognised by its own token, as before. Anyone the server does not recognise is refused.

## The risk that remains

The system records who reviewed each move, but it cannot prove the review was truly independent, because all of Echo's sessions run on the same machine account and share one key. The safeguard is the owner's own view:

- No item leaves Needs You until the owner has been sent a line about it, with a restore tap.
- The item stays on the project page.
- Nothing closes the project.

What can still slip: the owner might never read the line, or the Chief's reason might be wrong. In both cases the item is still on the project page and still in the owner's conversation, and one tap undoes the move.

## What does not change

No agent closes a project. Nothing is sent to Scout. No setting is flipped and nothing restarts. Undoing the change returns both projects to today's owner ask.
