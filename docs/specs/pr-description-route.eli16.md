# PR Description Route, in plain words

## What this is about

Every pull request has a description. Instar's merge checks read it: the declared kind of change, the user-impact section, the plain-language overview, the evidence, and the list of grouped changes. When a description goes stale, those checks make decisions on stale facts. So agents need a working, governed way to fix descriptions.

## What is broken today

There are two ways for an agent to edit a description, and both are broken.

The governed way is the GitHub connector. It asks the owner first, which is right. But the approval card can only show 2,500 characters of what is being changed, and nearly every real description is longer. When the input is too long, the system gives up and shows no card at all. So the governed path is a dead end for almost every real edit.

The other way is the command line (`gh pr edit`, or a raw call to GitHub's API). Nothing checks it. Six description edits went that way between 3 and 6 December, partly because the governed path was a dead end. The Chief of Staff has ruled that only the governed path may be used.

## What this change builds

**A complete approval card for description edits.** When an agent changes a long description, the owner gets one card showing exactly what changes: the pull request, its title, and every added and removed line. Nothing is cut off. He approves with Face ID, and that approval covers exactly that one edit. If the change is too big to show in full on one card, there are two ways forward, and the owner still approves each one. The agent can hand the server the change as a series of complete steps; the server sends one card per step, and sends the next only after the previous step is confirmed live. Or, when the change cannot be divided, the owner gets a card with a short summary and a private link to the whole change, and his approval covers exactly that new text.

The approval is tied to the description as it was when the owner saw it. If someone else edits the description before the agent's edit runs, the old approval is not used and a fresh card is made, because the owner would otherwise approve a change against text he never saw.

**A check after each approved edit.** Once an approved edit runs, the system reads the pull request back from GitHub and records whether the approved text is really there. If it isn't, it never puts anything back by itself, because that would be a second unapproved write. A match proves the approved text is there, not who wrote it; the daily test run makes the same modest claim (the route works and the bytes landed). The agent that made the edit can look up its own result with a private key it was given when the card was made; nothing is sent to it. If the result is still open an hour later, the Chief of Staff hears, and only a replacement card that names that result can hold this back, never for more than a day. GitHub keeps every earlier version of a description, so nothing is lost.

**A block on the command-line way.** A rule in the safety hook refuses command-line description edits on the Instar repository when it can see the edit sets the description. It names the governed path instead. An edit it cannot read, and a title-only edit, are allowed and recorded. It ships switched off.

## The order things go live

The Chief set two conditions. The block must not be switched on until the new card has worked from start to finish on a real long description. The first real case is the pending description edit on pull request #3826. So:

1. The card and the check ship on.
2. The owner approves the #3826 edit with the new card, and the check confirms it landed.
3. Then the block is switched on for the serving agent, and a later release switches it on for every agent.

This way there is never a moment with no working path at all.

The safety rules that never change: the owner approves before any write, one write per approval, every write is checked afterwards (and the check never writes), no raw description edit while the block is on, and every saved record must fit the storage's own size limit. Every other number (timings, limits, budgets, how many requests can wait at once) is a default that can be tuned in settings, and each change is logged. Most of them are soft budgets: going past one makes work wait its turn, not get refused. Only one has a ceiling, taken from a limit GitHub itself publishes.

A few more things the system does by itself. If an agent's edit has to wait (another approved edit was just made, the owner already has a full screen of requests, or GitHub could not be read for a moment), the system saves it, keeps retrying on its own with growing waits, and sends the card itself; once the owner approves it, the system sends the agent that asked the approved text itself, in a private message, so the agent makes the change, and if that agent cannot be reached, the Chief of Staff's own session gets it instead; afterwards the agent is told whether the change landed, without having to ask. If GitHub keeps failing, the edit pauses and the Chief of Staff is told; a paused edit stops checking GitHub until someone resumes it, the GitHub sign-in changes, or a newer approved edit lands on that pull request, and the Chief of Staff decides whether to drop it. If the system cannot save the edit (it is too big, too many are already waiting, or the save failed), it says so plainly instead of promising to keep it. After a restart the Chief gets a fresh key for every open result, so none is left without a way to close it. If a command-line edit slips past in a form the block cannot read, the system checks the description a minute later and tells the Chief of Staff if it changed. And on a setup with no way to show a very large change in full, the block only watches and records instead of refusing, so no edit is ever left with no way through, and the same happens when the system knows no approved route can work right now (for example GitHub access has failed); a brief outage does not change that watching into refusing on any machine with the same settings. One choice is kept on purpose: when the system's own checks are down, the block keeps refusing command-line edits rather than reopening them, because reopening on an outage would defeat the block.

## What this does not do

It does not let the serving agent edit descriptions without asking. A design for that went through six rounds of review and did not settle, because the connector cannot say in advance which GitHub account it will post under. The Chief is asking the owner at 9 AM whether such edits may instead run through Echo's own GitHub account inside the approval system, where the account is known before the edit. That is tracked separately (CMT-2831).

## What a reader needs to decide

Nothing new for the owner in this change: each long description edit costs them one Face ID tap on a card that shows the whole change, where today they get no card at all.
