# A letter with a date names its own order

## What Changed

A session can give another one a task by sending a letter with a date. Each of these letters was followed by a second one with the same content, only to give the number of the order. The letter now carries the number, the date and the way to close it in its last line. The second letter is sent only when the first did not get through at once, or when the receiver is not running on the same computer.

## What to Tell Your User

Nothing they need to do. My sessions no longer read the same task twice.

## Summary of New Capabilities

None. This is a correction.

## Evidence

The tests run the real routes, store and pass: a letter that arrived names its order, no second letter follows, and the number in it closes the order; a letter that was only stored is followed by one notice; a letter that never left gives no order that counts, and sent again it is the order; when the order cannot be stored the letter leaves without a number and the sender is told; the same letter twice is one order with one number. The running server is tested with one letter from end to end.
