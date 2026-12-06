# PR Description Route, in plain words

## What this is about

Every pull request has a description. Instar's merge checks read it: the declared kind of change, the user-impact section, the plain-language overview, the evidence, and the list of grouped changes. When a description goes stale, those checks make decisions on stale facts. So agents need a working, governed way to fix descriptions.

## What is broken today

There are two ways for an agent to edit a description, and both are broken.

The governed way is the GitHub connector. It asks Justin first, which is right. But the approval card can only show 2,500 characters of what is being changed, and nearly every real description is longer. When the input is too long, the system gives up and shows no card at all. So the governed path is a dead end for almost every real edit.

The other way is the command line (`gh pr edit`, or a raw call to GitHub's API). Nothing checks it. Six description edits went that way between 3 and 6 December, partly because the governed path was a dead end. The Chief of Staff has ruled that only the governed path may be used.

## What this change builds

**A complete approval card for description edits.** When an agent changes a long description, Justin gets one card showing exactly what changes: the pull request, its title, and every added and removed line. Nothing is cut off. He approves with Face ID, and that approval covers exactly that one edit. If the change is too big to show in full on one card, no card is made. The agent is told to make the change in smaller steps, each of which fits on a card.

The approval is tied to the description as it was when Justin saw it. If someone else edits the description before the agent's edit runs, the old approval is not used and a fresh card is made, because Justin would otherwise approve a change against text he never saw.

**A check after each approved edit.** Once an approved edit runs, the system reads the pull request back from GitHub and records whether the approved text is really there. If it isn't, it never puts anything back by itself, because that would be a second unapproved write. It tells the Chief of Staff, at most once an hour, with the list of pull requests to look at. GitHub keeps every earlier version of a description, so nothing is lost.

**A block on the command-line way.** A rule in the safety hook refuses command-line description edits on the Instar repository. It names the governed path instead. It ships switched off.

## The order things go live

The Chief set two conditions. The block must not be switched on until the new card has worked from start to finish on a real long description. The first real case is the pending description edit on pull request #3826. So:

1. The card and the check ship on.
2. Justin approves the #3826 edit with the new card, and the check confirms it landed.
3. Then the block is switched on for Echo, and a later release switches it on for every agent.

This way there is never a moment with no working path at all.

## What this does not do

It does not let Echo edit descriptions without asking. A design for that went through six rounds of review and did not settle, because the connector cannot say in advance which GitHub account it will post under. The Chief is asking Justin at 9 AM whether such edits may instead run through Echo's own GitHub account inside the approval system, where the account is known before the edit. That is tracked separately (CMT-2831).

## What a reader needs to decide

Nothing new for Justin in this change: each long description edit costs him one Face ID tap on a card that shows the whole change, where today he gets no card at all.
