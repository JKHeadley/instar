# Repeating a refused citation no longer makes it count as a known source

If an agent cites a message that cannot be found, repeating the citation used to change the answer. The first check could refuse it and the next could accept it as unconfirmed, even though nobody had found the message.

The history now keeps the refusal without treating it as evidence. If the citation is still missing and the refusal is all the agent has, the next check of a new citation refuses it again. A check that only records its decision still lets the note through.

An old pass caused by this fault looks like any other pass and stays. If the computer holding a source cannot be reached, the citation passes as "unconfirmed" and is remembered. Even if a later lookup finds no such message, it still passes as "unconfirmed" while remembered. The same applies to a missing reference checked as part of an existing text. A recorded deletion still takes precedence. Where the check is set to stop a note and not only to record, a new note that cites a missing message can now be stopped the second time too.

To undo the change, revert it.
