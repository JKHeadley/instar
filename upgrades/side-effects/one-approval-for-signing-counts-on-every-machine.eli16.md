# One approval for signing counts on every machine, a sent email is known, hidden requests give space back

**Change class:** capability — ladder: not applicable: it only finds an approval that the owner has already given and allows nothing by itself

These three small changes are tested together.

If you approve the signing of a file and your agent goes on with the work on another computer, it no longer asks you again. The approval counts only for exactly that file and that signature, and only until the time you approved.

If your agent runs on more than one computer, one of them sends its emails to you. The others now read its answer correctly, and if no answer comes your agent says that it does not know, instead of sending you the email twice.

When you tap Hide under a request on Home, the empty space closes up. The line that stays opens the request again.

To undo all three, revert the change.

## An approval to sign a file is found on every machine of the agent

Think of a family with one letter that must be stamped. The father says yes to it on the phone, to the daughter in the kitchen. Then the daughter has to leave, and the son in the workshop goes on with the letter. He does not know about the yes, so he calls the father again. And an hour later somebody else does the same.

Now there is one book, and one person who keeps it. Before anybody calls the father, they ask the keeper: is there a yes for this letter, with this stamp, to this address? If there is, the keeper writes down who does it now, and the work goes on. If somebody already does it, the keeper says who, and nobody calls. Only when the book has nothing is the father asked, once.

The yes is good for exactly that letter. A different letter, another stamp or another address is a new question. A later deadline does not make the old yes last longer.

What if the one who had the letter never comes back? After two hours another may ask to take over. Then the father is told honestly that the first may have finished already. If he says yes, the first one is out, and the first stamped letter stays the only one.

If the keeper cannot be reached, everybody waits. If a new keeper takes over and the old book is still on its way, everybody waits for it too. If the old book is lost, the father is asked once and told why. Nobody stamps on a guess.

To undo the change, revert it.

## An email the leading machine has sent counts as sent

Think of two people in an office. Only one of them has the stamps. The other hands over a letter and asks: did it go out? The colleague writes the answer on a card, on the inside. But the one who asked only looked at the outside, saw nothing there, and told everybody that the letter had not gone. To be safe, the same news was also pinned to the board.

Now the card is opened. If it says sent, it was sent. If it says no, the reason is read out.

And there is a third case: the colleague does not answer at all. Perhaps the letter is in the post, perhaps not. In that case nobody writes a second one. It is said honestly that it is not known. If the letter held a report, a copy is laid on the table with a note that the letter may have arrived as well.

Who may write to whom, and who has the stamps, is the same as before.

To undo the change, revert it.

## Give back space after hiding a request on Home

When you tap Hide under Needs you on Home, the empty space closes up. You can tap the remaining line to see the request again. After someone tapped Hide on Home, a single line of text still occupied the space of the full request. On a phone the closed row occupied 224 pixels. Home keeps space for the first request while it loads. A tap on Hide releases that space and leaves a compact row. Opening the request again restores the larger area. The headline still has room for a late status update. Home starts open each time. This change does not save a preference or change which requests appear. A narrow row must leave enough room to reopen the request. The check fails if the closed row is shorter than 44 pixels or taller than 64, if the next control shifts after a late response, or if the page scrolls sideways.

To undo the change, revert it.
