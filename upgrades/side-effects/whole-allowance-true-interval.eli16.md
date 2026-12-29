# Project checks use the whole allowance, and the project list shows the true interval

**Change class:** correction — corrects: observed: a project could wait until the next day even when the remaining allowance covered its check, and the reader of evidence could close a reservation while a judgment was running; and the project list could show a delay of 48 hours when the scheduler allowed another check after one hour — surface: the checks of whether a project may go on, and the project list

These two small changes share no file and are tested together.

A project could stop early for the day although one more check fitted into the allowance. Now the rest of the allowance is used, and an answer is used again until something changes.

The list of projects could promise a look in two days that really came within the hour. Now it uses the same clock as the program that does the looking, and says so when it does not know.

To undo both, revert the change.

## Use the remaining daily allowance for project checks

Suppose your project has enough allowance left for one more check. Previously it could stop early because the system tried to set aside enough for several checks at once. It now uses the amount left when that covers the check. It can reuse an earlier answer until the evidence changes or a review comes due. You can still ask for another look.

For example, imagine that a booking is still valid today but expires tomorrow. Even if the booking details stay exactly the same, the expiry date matters. When that date passes, the project gets another look. A change to an unrelated task does not trigger a paid check of the booking.

The daily limit still applies. If the next check costs more than remains, the project can still have to wait. The status shows when the allowance resets. That time tells you when the check can become affordable again. It cannot guarantee when the project will finish.

To undo the change, revert it.

## Show the same wake interval that the project scheduler uses

A project can be ready for another check sooner than the list suggested. The list now uses the same evidence as the scheduler to calculate the pause. A separate reason can still keep the project waiting.

Imagine you are checking on a project that has stalled. The list says the next check is two days away. The scheduler has already seen that the project needs attention and can check it again after an hour. Seeing two days on the page makes it hard to decide whether you need to step in.

The list now uses the same timing rules and the same kind of observation that the scheduler uses. When a recent observation gets too old to use, the list stops counting it just as the scheduler does. If this computer does not have enough information to tell you when the pause ends, the time is unknown. You can still see the project status.

The time says when the pause between wakes ends. A wake may still be held because nothing new can be done. Opening the list cannot cause a wake or change the pause.

To undo the change, revert it.
