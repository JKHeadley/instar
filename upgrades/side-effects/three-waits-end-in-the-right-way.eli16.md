# Three waits end in the right way

**Change class:** correction — corrects: observed: on 24 December 2026 in 24 hours 63 saves of a small note held the server of an agent with several machines for 49 seconds, up to 4.5 seconds each; between 6 and 24 December 2026 13 test runs failed because a folder was not empty while it was deleted; and on 24 December 2026 releasing a lock was reported as failed although it was free — surface: the replies of an agent with more than one machine, the shared delete of a folder, and the lock before typing into a session

These three changes share no file and are tested together. In all three the program waited for the wrong thing, or gave up in the wrong way.

An agent that runs on several machines keeps a small note of when to ask each of them for new lessons. The server stood still until the disk had confirmed every note, up to four and a half seconds. The note is still saved, but nobody waits for the receipt any more. The lessons themselves are still confirmed.

When the program deletes a folder, it first lists what is in it. If another program added a file after that, every further try used the old list and failed. Now each try makes a new list. If the folder really cannot be deleted, it still gives up after the same number of tries.

Before the program types into a session it takes a lock, held by a tiny helper. If the helper ended slowly it was ended by force, which frees the lock, and yet the program said that releasing it had failed. Now it waits until the helper is gone and says what is true.

There is nothing to set.

## A note about a visit does not wait for the disk

An agent can run on several machines. Each keeps an archive of finished actions and lessons, and every quarter of an hour it asks the others: do you have something new? To avoid asking too often, it keeps a small note for each machine: when may I ask again, and how many times did it fail?

Until now the server waited after each note until the disk had confirmed "this is stored for good, even if the power fails this second". On a quiet disk that takes a hundredth of a second. On a busy one it took up to four and a half seconds, and in that time the server does nothing else: no reply, no page. In one day that came to 49 seconds for 63 notes.

It is like waiting at the post office for a stamped receipt for a shopping list. For a contract that is right, for a shopping list it is not.

Now the note is written as before and put in place in one step, so it is never half written, and a restart of the server finds it. Only the waiting for the receipt is gone. If the power fails at the very moment, the last note can be missing, or all of them. Then the agent asks each machine once more than needed, and one that keeps failing up to six times more. Nothing else happens.

The archive itself, with the lessons in it, still gets its receipt every time. To undo this, revert it.

## A repeated delete lists the folder again

When the program deletes a folder, it first writes down what is in it, then removes those things one by one, and at the end removes the empty folder.

Sometimes another program puts one more file into the folder just after that list was made. Then the folder is not empty at the end. The delete tried ten more times, for more than five seconds, but it always used the old list. So it never saw the new file, and it failed every time.

That happened in 13 test runs in December. Each time the test had to run again, although nothing was wrong with the change being tested. Until now such tests were repaired one by one.

Now each new try makes a new list. As soon as the other program has stopped writing, the next try removes everything. In our measurement that took about one second instead of failing after more than five.

The newest version of the language the program runs on already does this by itself. The older one, which we also support, does not.

If the folder really cannot be deleted, the program still gives up after the same number of tries and reports the same error.

## A lock whose helper was killed is free

Before the program types something into a session, it takes a lock, so that no other process types at the same moment. A tiny helper program holds that lock. When the helper ends, the computer frees the lock by itself.

After the action the program tells the helper to end. On a very busy computer the helper sometimes needs more than two seconds. Then the program ends it by force. That frees the lock, exactly as wanted. But the program still said: releasing the lock failed.

That false message came at a bad moment. The action itself had already been done, and the error took the place of its result. A test showed it on 24 December.

Now the program waits until the helper is really gone and then says what is true: the lock is free. Only if the helper is still running two seconds after it was ended by force does it report a failure, because then the lock may really still be held.
