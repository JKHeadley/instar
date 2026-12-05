# Machine coherence reopen bar — plain-English overview

## What this is

When I run on several machines, a guard called machine coherence compares them. It checks things like which instar version each one runs. If they disagree, it opens an "episode": a record that says "my machines are out of step on X". When they agree again, it closes the episode.

A separate system, the maturation ladder, decides when a feature is mature enough to switch on for everyone. For this guard it watches three numbers: how many episodes opened, how often the guard gave up because there were too many, and how often a closed episode came straight back (a "reopen").

## What was wrong

The numbers looked fine: only 2.3% reopens. The behaviour was not. Reading the guard's own log, 370 of 387 episodes opened within two minutes of an episode closing as "restored", and in every case I could check the machines had never agreed. One machine had simply moved from one version to another while the others were still on a different one. The guard identified a disagreement by the exact values ("these machines on 2170, that one on 2175"). When the values changed, it thought the old disagreement had healed, closed it, and 30 seconds later opened a "new" one. Its reopen detector also matched exact values, so none of these counted as reopens. The bar was measuring activity, not recovery.

## What changes

- A disagreement is now identified by what it is about (for example "instar version"), not by the exact values. If a machine changes version while they still disagree, the episode stays open and just records the new values.
- An episode closes as restored only when the machines have really agreed for 15 minutes in a row, not after 90 seconds.
- If the same disagreement comes back within an hour of a close, it is logged and counted as a reopen.
- The ladder now counts reopens against all episode starts. It only uses the new, correctly labelled log lines. Because real episodes are far rarer than the old flapping ones, its sample sizes are lowered so a healthy guard can meet them.

## What does not change

The guard still never blocks or restarts anything; it only reports. It stays switched off for other people's agents. Nothing here moves it to "on for everyone"; that only happens later, if the corrected numbers hold.

## Safeguards and undo

If this is wrong, a plain revert undoes it. The stored episode file keeps the same shape. The 15-minute hold is a setting, so it can be set back to zero without a release.

## What you need to decide

Nothing. This is a correction inside an approved maturation review, and no constitution change is involved.
