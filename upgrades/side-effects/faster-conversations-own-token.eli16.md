# Faster history and photos in conversations, and an own token for a named account

**Change class:** correction — corrects: observed: in December 2026 repeated reads of unchanged records and repeated scans of folders delayed the recovery of a conversation. S1788 and S2328 are capabilities, ladder not applicable: the first acts only for a named account, the second shows the same photos faster — surface: the notes an agent gathers when it returns to a conversation, the photos in a conversation on the web page, and which sign-in a new Claude session starts with

These three small changes share no file and are tested together.

When your agent returns to a conversation, it gathers the notes that help it to go on. A long conversation can have hundreds of them, and until now each request opened all of them again. Now it still checks which files are there, but takes an unchanged note from memory. A note that changed is read again.

If your agent uses several Claude accounts, you can name an account whose sessions start with a long-lived token. It then keeps working when the normal sign-in of this account has ended. If the token fails, only the normal sign-in of the same account is used, never a key that costs money.

A conversation with photos loaded every photo in full size, even though it was shown small. Now you see a small copy almost at once, and a tap opens the photo itself. The small copies are made on your own computer and sent to nobody. The iPhone and Mac apps get this with their next versions.

To undo all three, revert the change.

## The history of a conversation is not opened again when nothing changed

When your agent returns to a conversation, it gathers the notes that help it pick up where it left off. A long conversation can have hundreds of notes. Until now, each request opened all of them again, even when nothing had changed.

The agent still checks which files are there. It looks at each file’s identity, size and the times it changed. If those details match, the agent can reuse a small note it already read. Each caller gets its own copy. Editing one copy cannot change what the next caller sees. If a note disappears, it drops out of the next list. A new note written by this server replaces the previous one right away.

The agent also spends less time looking for old recovery copies. It can check a folder once an hour when it saves a copy there. The seven-day rule still applies. The notes kept for faster reading live only in memory and disappear on restart. You do not need to set anything up.

To undo the change, revert it.

## A named Claude account can start its sessions with its own long-lived token

Think of a workshop with several vans. Each van has its own key, and that key wears out every few weeks. Then the van stands in the yard until the owner has a new key cut, even with a full tank.

There is a second key for each van that lasts much longer. Until now it was only used to read the fuel gauge.

Now the workshop can write beside a van: start this one with its long-lasting key. Vans without such a note are started as before.

What if that key does not turn? Then the helper takes the old key of the same van. The helper never takes the key of another van and never the rented one that costs money by the hour. If the old key does not turn either, the van rests, and that is said.

Whether a van can drive is believed only after its key has really started it once.

To undo the change, revert it.

## A conversation with photos opens fast

Imagine a museum with a long hall. The visitors walk through it and look at the paintings from a distance. A painting that somebody likes is looked at from close by.

Until now the guard carried every painting into the hall in its huge wooden box, also for visitors who only walked past. The boxes blocked the door, and the visitors stood in front of empty walls and waited.

Now the museum has a small photo made of each painting the first time somebody comes. The small photos hang in the hall at once. Whoever stops at one and points at it is shown the real painting.

The guard still asks each visitor first whether they may enter the room. Whoever may not see a painting does not see its photo either. If a painting leaves the museum, its photo is taken down the same moment.

Sometimes the camera is broken, or a painting is so small that a photo of it makes no sense. Then the guard brings the painting itself, as before. And if the photographer is slow one evening, nobody waits for long: the painting comes, and the photo hangs there for the next visitor.

The photos are never sent out of the building. They are made in the museum, with a camera it has always owned.

To undo the change, revert it.
