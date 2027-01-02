# Taking a change back from a helper machine that went quiet (plain version)

## What this is about

Our test line has a main machine (the coordinator) and helper machines (peers). The coordinator hands a change to a helper, and the helper tests it and reports back. The coordinator checks on the helper about once a minute.

Sometimes a helper goes quiet in the middle of a test. A laptop is closed, a machine restarts, or the network drops. Until now the coordinator kept waiting for up to an hour before it would test that change anywhere else. On 19 December one change sat stuck like this for almost an hour while the coordinator had nothing to do.

Most of the time that waiting is on purpose. Ordinary changes are reserved for the M5, and the coordinator keeps itself free for checks of main. This change does nothing while that reservation is on. It matters in "travel fallback": once the agent running the coordinator has looked into the M5 going quiet (it usually gets an alert after about three failed checks) and switched the reservation off, so ordinary changes may run elsewhere. Before this change, a test the M5 had already accepted could still hold its change for up to an hour even after that switch.

## What changes

If a helper has failed every check for 10 minutes in a row, the coordinator takes the change back and tests it itself. That only happens when all of these are true:

- it is an ordinary change, not a check of main itself;
- the helper had accepted it;
- the reservation for that helper has been switched off on purpose (travel fallback). If that setting is on, missing or unclear, nothing changes. Other helpers are not affected, because nobody has said their work may move.
- the coordinator still holds the right to run tests (its lease), unchanged during the check.

The coordinator first writes down "this change is now mine" and saves it. Only then does it tell the helper to stop and start the test itself. If the save fails, it does nothing and tries again a minute later, so a crash can never leave things half done. The old one-hour limit still applies in that case, so a broken save never makes things worse than before.

Any answer from the helper other than "I don't know this test", even one the coordinator cannot act on yet, starts the 10 minutes again.

## What can go wrong, and why it is safe

The helper might not really be gone; the coordinator just cannot reach it. Then the "stop" message is lost, and the helper may keep testing the same change for a while, until its own time limit (judged by whether the test is still making progress, at most two and a half hours). That wastes some machine time, but it cannot cause a wrong result. The coordinator never reads that helper's answer for this change again, never sends the change to another helper, and only the coordinator ever lands a change. While that leftover test runs, it takes one of the helper's places; once both places are busy the helper turns down new work until one is free. The coordinator waits less time. If the stop message is lost, both copies can run together for longer. Only the coordinator's result counts. Today's rules could even hand the change to a second helper; this change never does. Telling the helper to stop again once it answers is a separate follow-up, already on the to-do list with an owner and a date.

## What you will notice

Nothing while ordinary changes are reserved for the M5. In travel fallback, a change the M5 accepted before it went quiet gets tested on the coordinator about 10 minutes after the M5 went quiet (once nothing else on the coordinator, such as a hold on that change, stands in the way), instead of waiting up to an hour. Nobody has to do anything for this; switching to travel fallback is already the agent's own step.

## Added on 30 December 2026

One detail has changed since this was written. If a helper answers "I don't know this test", for example after a restart, the coordinator used to give up on that test after two minutes and count it as a fault of the helper. Now it first asks twice, tells the helper to cancel, and checks that the helper's place is really empty. Only then does it free the place, and it no longer counts this as a fault. The 10-minute rule for a helper that has gone quiet stays the same. This change has been on main since 29 December 2026 (#5688).

## Added on 1 January 2027

A helper that goes quiet has often only lost its internet connection, and it goes on testing. Until now the coordinator threw its result away when it came back a few minutes late, and the same test ran a second time for nothing.

Now the coordinator still takes the change back after ten minutes and tests it itself, but it no longer tells the helper to stop. Once a minute it asks for the result. If the helper comes back with a finished one, green or red, that result goes through the same checks as any other and counts, and the second test stops. If the second test was finished first, that one counts. Only one of the two is ever written down.

A late result does not count if other work has landed in the meantime, because it was tested on an older state.
