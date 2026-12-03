# Draining one test machine: the plain-English overview

## What this is

Instar checks every pull request on a set of test machines before it merges. One machine (the coordinator) hands each change to a free test machine (a peer), which runs all the tests and sends back a signed answer. Sometimes the person who looks after a machine needs it to themselves for a short while, for example to run one particular test by hand. On Saturday night that went wrong twice. The only way to take a machine out was to remove it from the coordinator's list, and removing it while it was running a check threw that check away. So people waited for the check to finish and then removed the machine. The coordinator was faster: it handed the machine a new check about two seconds after the last one ended, before the edit landed, and the window was lost.

## What already exists

A test machine can already say "I'm busy" in two places: in its status, which the coordinator reads before offering work, and in its answer to an offer, where it can turn the offer down. The coordinator treats a turned-down offer as "try later", not as a fault. What was missing was a way for the machine's owner to tell the machine itself to be busy for a while.

## What is new

1. The owner can mark their own machine **draining**. A draining machine says it is busy and turns down any new work (a full check, a follow-up diagnosis of failed tests, or a slice of another machine's check), but the check it is already running finishes and its answer counts as usual. You can set it while a check is still running, so there is no race at the end.
2. Because the machine itself makes the call, it does not matter which machine is coordinating that night, or whether the coordinator has the newest version.
3. A drain can have an end time, after which the machine takes work again by itself. One drain can last at most 7 days.
4. The request that sets or lifts a drain answers with whether the machine still holds a check and whether anything else is using it. The owner knows exactly when their window really starts.
5. Each drain records how many offers it turned away and whether the check it was holding finished.

## Safeguards

- A drain never stops, cancels or shortens a check that is already running.
- The machine checks for the drain twice: before and after it looks up the change it was offered. A drain set in the middle of an offer still wins.
- An end time that cannot be read counts as "still draining", never as "not draining".
- With no drain set, everything behaves exactly as it does today.
- Each drain set or lifted is written to the audit log.

## What is not in this change

The idea of letting the Laptop run only the quick test groups, leaving the slow integration group to the bigger machines, needs a way to build one answer from tests run on two different machines. Nothing does that today. The spec writes up the two possible designs, but building one is a separate, larger job, kept apart so this fix is not held up.

## What you need to decide

Nothing. The Chief of Staff asked for this on Sunday 29 November after the two lost windows, and Throughput, who runs the test line, agreed the design and the one hard requirement (a drain set in the same moment a check ends must still stop the next hand-out). Everything here is reversible: removing the drain field restores today's behaviour.
