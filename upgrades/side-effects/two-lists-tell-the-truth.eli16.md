# Finished cards leave the list, and a failing job is always shown

**Change class:** correction — corrects: observed: on 25 December 2026 the live Work Board of one agent held 789 open cards whose promise was already recorded as delivered or withdrawn and that no call could close; reports (fc8a78f1, 573e2ce2) of 22 and 25 December 2026 of a scheduled job that failed 236 times in a row while nobody was told, because the agent had no messaging service — surface: the list of cards that have not started on the Work Board and the notice about a scheduled job that keeps failing

These two small changes share no file and are tested together.

An agent writes down each promise, and the server makes a card for it on the Work Board. When the promise was over, the card stayed in the list of cards that have not started, and nothing could take it away. The server now moves such a card to the archive, with the reason, once every promise on it was delivered or withdrawn. Nothing is deleted, and one call puts a card back.

If your agent has neither Telegram nor another messaging service, you never learned that one of its scheduled jobs kept failing. The notice now appears on the attention list in the app, with one entry for each job. It is closed by itself when the job works again.

To undo both, revert the change.

## A finished promise takes its never-started card with it

When an agent promises to do something, it writes the promise down. The server also makes a card for it on the Work Board, so that the work can be seen.

When the promise was kept or taken back, only the promise was marked as over. The card did not notice. It stayed in the list of cards that have not started yet, and no command could take it away. On December 25 this list held 1,119 cards of one agent. For 789 of them the promise was long over. A list like that hides the few cards that still matter.

Now the server looks at these cards in a round it already makes. If a card never started, and every promise on it was delivered or withdrawn, the server moves the card to the archive and writes down why. It does this in small portions, so the old cards disappear over some rounds and new ones follow by themselves.

Some cards are left alone on purpose. A card stays if a person touched it or asked for it, if any work was written on it, or if one of its promises is still open. It also stays if the promise only ran out of time, because that does not show whether the work was done. A person or an agent has to look at those.

Nothing is deleted. The card keeps its history, and one call puts it back. A card that was put back is not archived again by the server.

## A failing job is listed for the owner when no messaging service exists

Your agent has little jobs that run every day. If one of them breaks, the agent writes you a message.

But some agents have no way to write messages. For them it was like this: the agent wrote the letter, found no letter box, put the letter back into its pocket, and tried again an hour later. For ever. You never learned that something was broken.

There is a notice board in the app for exactly such agents. The part that watches the jobs just did not know about it.

Now it pins the note there. There is always only one note for one job, and it is taken down when the job works again.

Whoever gets messages on the phone notices no change: there the message comes as before. The notice board is only for agents that cannot write to anybody. So a broken job no longer stays hidden for weeks.

To undo the change, revert it.
