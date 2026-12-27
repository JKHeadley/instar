# A letter with a date is one letter, and a late answer is not written

**Change class:** correction — corrects: observed: on 2026-12-26 every letter that was sent as an order was followed by a second letter announcing the same order; on 26 December 2026 an answer that came after the end of the check was still written — surface: letters between sessions that carry a date and the check of missing account addresses at a start

These two small changes share no file and are tested together.

The first is about letters between the sessions of an agent. A letter with a date is an order, and it used to arrive twice: once as the letter, once as a notice about it. Now the letter itself ends with the number, the date and how to close it.

The second is a tiny gap in a check that runs at a start. It ends after 30 seconds, but an answer in the last moment could still be written although the check had already said "not repaired". Now nothing is written once the check has ended.

To undo both, revert the change.

## A letter that is an order names its own order

One session of the agent can write to another and give the letter a date. The letter is then an order: it is written down, reminded of just before the date, and it comes back when nothing happened.

Until now such an order arrived twice. First came the letter. A few seconds later came a second message with the number of the order, the same text again and the way to close it. The receiver had to read both, and every message starts a whole new round of work.

Now the letter says it itself. Its last line gives the number, the date and how to close the order, so the second message is not needed. For that the order is written down just before the letter leaves, and it counts only once the letter has left. If sending fails, there is no order. If the same letter is then sent again, it gets the same number.

The second message still comes when the letter did not get through at once, for example because the receiver was busy, and when the receiver is not running on this computer. Better twice than not at all. The reminders before and after the date stay as they were.

To undo the change, revert it.

## A late answer is not written after the check has ended

The agent can work with several subscription accounts. For each one it stores the address that the account belongs to. Very old entries can lack that address. When the agent starts, it looks up the missing ones: it asks each login which address it belongs to and writes the answer down.

This check has a time limit of 30 seconds, so that a slow answer does not hold up the start. When the time is over, the check reports which accounts it could not repair, and that is meant to be final. An answer that comes later should be thrown away.

Almost always it was. But there was a tiny gap. The end of the check is set by a timer. The last question before writing looked at the clock on the wall instead. The two are not exactly the same: a timer can ring a moment before the clock shows the full time. An answer in just that moment was still written down, although the check had already said "this one was not repaired".

On 26 December a test met this moment. It failed once and passed when it was repeated.

Now the last question before writing is a double one: is there still time, and is the check still running? If the check has ended, nothing is written any more.

A new test shows it without depending on luck: in that test the clock stands still, so that only the end of the check can stop the late answer. Without the change this test fails every time.

For people nothing else changes. The time limit, the messages and the way to repair an account by hand stay as they were.
