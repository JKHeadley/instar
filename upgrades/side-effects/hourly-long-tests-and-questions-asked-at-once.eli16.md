# Main runs its long tests once an hour, and the merge step asks its questions together

**Change class:** correction — corrects: observed: on 26 December 2026 main started its long tests at the code host after every landing, 98 of 120 runs in a day were cancelled unfinished, and they held half of the machines there nearly all day; measured on 27 December 2026, the test machine waited about 26 seconds between a green result and the next change, about 10 of them in questions asked one after the other — surface: the workflow of the main branch and the merge step of the test line

These two changes to our own test and merge programs are tested together.

The code host tests main once more after our own machine did. That net started again after every landing and was nearly always stopped halfway. Now the long tests run once an hour when something has landed, and at once after a red run. A round with nothing to do ends as cancelled, so nobody takes it for a green main.

Before a tested change is merged, a program asks many small questions. Until now it waited for each answer before it asked the next. Now it asks those that do not depend on each other at the same time, and asks the important ones again right before the merge.

To undo both, revert the change.

## Main runs its long tests once an hour

After a change has landed, the code host runs all our tests once more. It is a safety net under our own test machine, which has already tested the change.

This net started again after every single landing. Changes land every few minutes and one round takes most of an hour, so nearly every round was stopped halfway by the next one. In one day 120 rounds began and only 21 gave an answer. Meanwhile they held ten of the 20 machines we get, and other checks had to wait.

Now the long tests have a timetable. A small first step asks: has something landed since the last tested version, and is that more than an hour ago? Then the tests start. If the last round was red, the next one starts as soon as something newer has landed, so a repair is seen quickly. The same version is never tested twice in a circle. Anyone may start a round by hand.

A round that finds nothing to do ends as cancelled. That matters: if it ended as passed, somebody could take it for a green main although nothing was tested. The part of our server that watches this net now asks for these rounds by name.

What could go wrong? A fault that only shows on Linux is found up to an hour later, and then several landings may be the cause. The page of the round lists all of them since the last green one. Our own test machine decides about landings as before; it does not wait for this net.

## The merge step asks its independent questions at the same time

When a change has passed all its tests, a program puts it into the main version. Before it does, it asks many small questions. Is this still the same change? Has somebody put a stop on it? Is main still where the test began? Who has to agree?

Until now it asked them one after the other and waited for each answer, as if you called ten people and only dialled the next number after hanging up. Some it called three times. All this time our test machine stood still, because the next change may only start when the one before it is in.

Now it makes the calls that do not depend on each other at the same time. The checks themselves stay as they are, in the same order, with the same answers.

Two things keep this safe. Right before the merge the program throws all early answers away and asks the important questions again: is it the same change, and has main moved? And if an early question gets no answer, it is simply asked again by the check that needs it, as today.

It can cost something too. If the code host is very slow, the early questions can take up to thirty seconds more than today. We compare the first ten changes with the ten before them.
