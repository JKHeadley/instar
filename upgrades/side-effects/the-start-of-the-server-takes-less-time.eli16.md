# A server starts sooner: a short wait for other machines, no new count of all usage rows

**Change class:** correction — corrects: observed: a server start used up the full three seconds it may wait for the first answers of the other machines, and the answers came later anyway; every server start counted the whole table of usage rows, only to write a number that already stood there — surface: the start of the server and the start of the server

These two small changes share no file and are tested together.

If your agent runs on several computers, its server asked the others at every start whether everything fits, and waited up to three seconds for them. Often no answer came in that time. Now it waits a quarter of a second and lets the question run on beside the start. The check itself is as strict as before.

Your agent keeps a table of how much each model was used. At every start of its server it counted the whole table, although the result was already written down, and could do nothing else meanwhile. Now it takes the number that is there and counts only the very first time.

To undo both, revert the change.

## A server start no longer waits three seconds for the other machines

Mia wants to open her little shop in the morning. Before she opens the door she calls her two brothers and asks: "Is everything all right with you?"

Until now she stood at the telephone and waited, with the door shut. Her brothers are slow. They always called back only after she had given up waiting. The children outside stood in the cold for nothing.

Now Mia calls, listens for one short moment and then opens the door. The telephone goes on ringing beside her. When her brothers call back, she writes their answer down just as before.

There is one drawer in the shop that Mia may only open when both brothers have said yes. That has not changed. As long as they have not called, the drawer stays shut. Only the door of the shop opens sooner.

To undo the change, revert it.

## A server start no longer counts all usage rows again

Tom has a big box of marbles. On the lid there is a note with their number. Whenever Tom puts a marble in or takes one out, he changes the note at once.

And yet, every morning Tom tipped out the whole box and counted all the marbles. Then he looked at the note, saw that a number stood there already, and forgot what he had counted. The more marbles he had, the later he came to breakfast.

Now Tom looks at the note first. If a number stands there, he believes it, because he has always kept it right. Then he goes straight to breakfast.

Only with a brand new box, where there is no note yet, he counts once. Then he writes the number on the lid, and from that day on he never has to count them all again. His mother is glad that he is no longer late.

To undo the change, revert it.
