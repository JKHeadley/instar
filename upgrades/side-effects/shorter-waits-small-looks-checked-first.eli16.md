# Lists wait less, agents keep their notes, and checked requests close the same night

**Change class:** correction — corrects: observed: One quick reply from an unreliable computer could make the next list wait the full five seconds again.; On 31 December 2026 one look for a new version fetched 1.4 MB from the registry to read a single number.; On 31 December 2026 finished requests with a checked proof still stood open, because the nightly look had stopped at its daily share for old requests before it came to them.; On 31 December 2026 a full test run was red although every case in it had passed.; In the night of 30 December 2026 no conversation on a computer got a note of its recent work for about ten hours, because the notes counted against the shared daily cents of the model queue. — surface: Lists assembled from several computers, including Needs You, Accounts, sessions and chat search. and your computers fetch far less data when they look for a new version and the list of what a person has asked for and the tests of the dashboard and the short notes an agent reads when it takes up its work again

These five small changes share no file and are tested together.

Some lists are put together from several computers. If one of them keeps dropping out, the list used to wait for it again and again. Now the agent remembers for ten minutes that this computer was silent, and waits only briefly. The list opens sooner, and it still names the computer whose rows are missing.

Imagine a library that puts out a new edition of one book almost every hour. To learn the number of the newest edition, your computer carried home the complete catalogue every time. Now it reads the small sign at the door. If the sign is missing or odd, it asks for the catalogue, just as before. The book itself is still checked by its seal before it is used.

In the lost property box some things already carry a green ribbon: the owner has come, a colleague has checked it. They only have to go out. Until now they waited in one line with the hard cases, and when the time was up they stayed in the box. Now the ribbons come first, and at the end the sheet says how many things were not looked at.

A test cut a line on purpose and then closed its small shop. The other side rang once more, nobody was there, and because nobody had said what to do with that, the whole day counted as failed. Now both sides know that a closed shop is no accident.

Everybody in an office shares one prepaid card for errands. One assistant writes notes for the next shift, and each note was charged to the card, although the assistant has a pad of paper with its own limit. One evening the card was empty, and nobody wrote a note until morning. Now the notes count only against the pad, and the card is there for the others again.

To undo all five, revert the change.

## Remember a recent silence after a computer replies

When one of your computers keeps dropping out, you can see the rest of the list sooner. You do not need to change any settings.

Imagine that one computer stops answering. The next time you open the list, the other computers have already sent their items. Without a saved page, the list gives the silent computer less than half a second before showing what is ready. The request keeps running in the background.

Now suppose that computer answers quickly once. It may still be having trouble. For ten minutes after its last silence, the list gives it up to two seconds to reply. That gives a computer that needs a second and a half time to send its items. A computer that has been answering normally keeps its usual wait.

The tradeoff is that a computer taking longer than two seconds may be missing from the list more often during those ten minutes. The list tells you which computer is missing. A later update can include its items once it answers. An incomplete list does not mean there is nothing for you to do.

Once those ten minutes have passed, a computer that has answered gets its usual time again. One that has stayed silent still gets the short wait. Sending a message to a session, closing it or restarting it still requires a fresh check of that session.

To undo the change, revert it.

## The look for a new version reads one number, not the whole list

Imagine a big library that puts out a new edition of one book almost every hour. You only want to know the number of the newest edition. Until now you asked for the complete catalogue of every edition ever printed, carried it home, opened it, and read one number on it. Then you threw the catalogue away.

The library also has a small sign at the door. It says which edition is the newest, and nothing else. Now you read the sign.

What if the sign is missing, cannot be read, or shows something odd? Then you ask for the catalogue, just as before. What if you do not use this library at all but another one, because somebody set it up that way? Then you do not look for a sign there. You ask for the catalogue at your own library, as always.

Reading the sign does not take the book home. When there is a new edition, it is still fetched from the same place, its seal is still checked, and it is still never swapped for an older one.

Two rare cases differ a little. Somebody may have told the old program to follow a different mark than the newest edition. The sign only knows the newest one. And a computer that can only reach the library through a special door set in the old program's settings does not find the sign; it waits up to five seconds and then takes the old way.

You do not have to set anything. The answer is the same number, and it costs almost no data.

## A request with a checked proof closes the same night

Every evening Nora goes through the lost property box at the swimming pool. She has time for ten things that need thinking: whose is this scarf, does this key still fit anything?

Some things need no thinking. Their owners have come, a colleague has checked it and tied a green ribbon around them. They only have to go out of the box.

But Nora took everything in one line. After ten hard ones she switched off the light and wrote "done" on the sheet. Things with a green ribbon stayed in the box for days, just because they lay further back.

Now she takes the ribbons first. Then come the ten hard ones, not one more than before. And on the sheet she writes how many things she did not get to, so nobody believes she looked at everything.

A ribbon is still looked at. If the owner has said since then, "No, that is not mine", it stays in the box.

To undo the change, revert it.

## One dashboard test no longer turns a whole test run red after its cases have passed

The dashboard shows live sessions. It keeps a connection to the server open, and if that connection drops, it tries again by itself after about a second. The connection between two machines does the same.

A test checks what happens to your typed text when such a connection drops. For this it starts two small servers of its own and cuts the line. When it is finished, it shuts the servers down.

Sometimes the page or the other machine tries to connect once more just after that. Nobody is there any more, so the computer answers: refused. In a real browser that is a quiet matter, and our real program listens for it as well. The two stand-ins in the test did not listen. The refusal then counted as an error that belongs to no case, and the whole test run was red although every case had passed. This happened on 31 December 2026.

Now both stand-ins listen for the refusal, as the real ones do.

Errors outside the cases still turn a run red in every other place. Nothing changes in the program itself.

## Agents keep getting notes of their recent work when a shared daily limit is reached

Imagine an office where everybody shares one prepaid card for small errands. When the card is empty, nobody goes out until the next morning.

One assistant writes short notes: this is what we are doing. If you are interrupted, you read the note and go on. Each note was charged to the shared card at an assumed price, although the assistant has paper of its own, with its own limit for each day. One evening the notes had emptied the card. After that no note was written until the morning, and the other errands waited too.

Now the assistant no longer uses the shared card. The own supply of paper is the limit. The other errands have the card for themselves again, and the part of it kept for a person who asks for something stays untouched.

To undo the change, revert it.
