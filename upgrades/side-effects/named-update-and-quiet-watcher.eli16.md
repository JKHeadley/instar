# One named release can be installed, and the connection watcher no longer blocks

**Change class:** correction — corrects: observed: on 24 December 2026 from 15:50 to 16:23 PT one machine could not take the published release 1.3.2471, because npm's pointer to the newest stood on 1.3.2468 and the update request took no number; it was updated with a hand-written script — surface: the update request installs the release it is asked for

These two small changes share no file and are tested together.

The first is about updates. The agent could only ask the public store for "the newest version". A small sign there says which one is the newest, and that sign sometimes lags behind. One afternoon the version that was needed lay in the store, but the sign still named an older one, and somebody had to install it by hand. Now the request may name one release. Everything else stays as it was: the same installer, the same checks, the same restart. Such a request is only taken from the machine itself, and a machine that runs tests for another one keeps its own form, so that both stay on the same version.

The second is about a watcher that looks every fifteen seconds whether an open conversation has lost its connection. It read the screens one after the other, and the server stood still during each read. With forty conversations that adds up to seconds. Now the server goes on working while a screen is read, as with the two watchers beside it. What counts as a lost connection, and what is done about it, does not change.

## A machine can be updated to one named release

Imagine a library that gets its books from a big shop. The librarian could only ever say one sentence: "Please send me the newest edition." Most of the time that is exactly right.

One afternoon it was not. Edition 71 had been printed and was lying in the shop. But the sign in the shop window still said "Newest edition: 68". So whoever asked for the newest one got number 68. The librarian needed 71, knew that it was there, and had no way to ask for it. In the end somebody walked over and fetched it by hand. That took half an hour.

Our program is the book, the shop is the public store for programs, and the sign is a small pointer there that says which edition is the newest. The pointer sometimes lags behind. We cannot move it ourselves.

Now the librarian may also say: "Please send me edition 1.3.2471." The rest stays as it was. The same messenger goes, the parcel is checked in the same way, and the library closes for a moment only when it is allowed to.

A few libraries belong to a group that compares its books every day. In that group everybody must have the same edition as the head library, or the comparison is worth nothing. They have their own order form that makes sure of it. If one of them uses the ordinary form with a number, it gets the answer: "Please take your own form."

And the order with a number is only taken from somebody who stands in the library, not by telephone. Ordering the newest edition works from outside as before.

If the messenger is already on the way with another parcel, or if something must not be changed right now, the librarian gets a clear no with the reason, not silence.

## The watcher for lost connections no longer blocks the server

Imagine a small post office with one clerk at the counter. Every fifteen seconds he has to find out whether one of forty telephones in the building has gone dead. So far he went to each telephone himself, one after the other, and picked it up. Each trip was very short. But forty trips add up, and while he walked, nobody stood at the counter.

Two colleagues have similar rounds. They stopped walking long ago. They send a helper to each telephone and go on serving people until the helper comes back with the answer. Only this one round was forgotten.

Now it works like the others. The clerk sends a helper to the first telephone, serves people in the meantime, hears the answer, and sends the helper to the next one. If a round is not finished when the next one should begin, he does not start a second one on top of it. If the office closes while a helper is still out, his late answer is not used any more.

Our program is the clerk, the telephones are open conversations, and "gone dead" means that a conversation has lost its connection. We counted 1,450 such trips in five minutes on one evening, with more than eight seconds in which the program served nobody. A good half of them belong to this round.

What happens with a dead telephone stays exactly the same: the same signs, the same attempts to repair it, and the same message if it does not work.

Sending a helper is not free either. It costs a bit less than half of a trip. That is why this makes the program smoother, but does not take away all of the waiting.
