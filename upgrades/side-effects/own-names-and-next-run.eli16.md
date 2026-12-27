# The next change starts at once and conversations carry their own names

**Change class:** correction — corrects: observed: on 27 December 2026 the next change went to the test machine 22.5 seconds after a landing, because its load report still read saturated; on 27 December 2026 the list of conversations by project showed titles of projects as names of conversations — surface: the time between a landing and the start of the next test run and the list of conversations and the search of the dashboard and the phone app

These two small changes share no file and are tested together.

After one change is in, the next one could wait up to half a minute, because the test machine still looked busy from the work it had just finished. Now it gets the next change at once. No test is left out.

The list of conversations and the search show each conversation under its own name, also when its project is called something else. If the name is not known yet, you see “Unnamed conversation”. The links open the same conversations as before.

To undo both, revert the change.

## A test machine that has just calmed down gets the next change at once

Another computer tries out every change before it goes live. As soon as one change is in, the next one may start there.

Before we send it, we look at how busy that computer is. It looks at itself every 15 seconds and says “very busy” when two of its last three looks were busy. Right after a test run this is still true for a moment, although the work is over.

For this moment there is a rule: if it is only our own work that just ended, go on. But the rule wanted to see at least one sign of that work in the newest look. If the newest look was already calm, there was no sign, and the rule said no. So the computer was left waiting just when it was free.

Now a calm newest look is a yes. If there is another sign, such as short memory or a slow server, it is still a no. And our record now writes down which signs there were.

To undo the change, revert it.

## A conversation shows its own name, not the title of its project

Think of a row of mailboxes. On each box stands the name of the family that lives there. One label has fallen off, and somebody helpful writes “Kitchen being repaired” on that box, because that is what the family is busy with.

The postman now looks for the family and finds no box with its name. The words on the box are true, but they are not the name.

That is what the list of conversations did. When it did not have the name of a conversation at hand, it wrote the title of its project there. Whoever looked for the conversation by its name did not find it.

Now a box carries a name only if it is really the name. The name is fetched together with the list of what the families are busy with, so it is there at once. And if nobody knows the name, the label says so: “Unnamed conversation”. The box still opens with the same key.

What the family is busy with has its own place, on the page about the work.

To undo the change, revert it.
