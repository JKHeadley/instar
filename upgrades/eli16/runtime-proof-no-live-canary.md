# ELI16 — a standard stops claiming a check that is not running

## The problem in plain words

One of Instar's standards says every important outcome needs a live check that regularly proves it still works. As its example, the standards registry said such a check was running: a test message sent between every pair of machines every half hour.

It was not. The check is set up on one machine only, it runs only while that machine is the leader, and the last time it ran, on 29 November (UTC; the evening of 28 November Pacific), it had failed 35 times in a row. It has not run since.

## The fix

Six lines of the registry now say what is true: on those machines no recurring check proves that a message arrives. The deadline for closing that gap stays where it is, 19 April 2027, and the text names the first real check that is being built.

The wording was approved on 30 November but never reached the main copy of the project. This carries it there. One line differs from what was approved, in four places: the deadline date is the current one, two phrases about when the check last ran now give the time the machine's own file records, and one sentence was added saying what the same files show today.

## What is not done

The check itself is not fixed by this. Why it failed 35 times is a separate question with its own owner.

## What you will notice

Nothing changes in how the software behaves.
