# When the lead comes back and nothing changed, carry on

## What this is about

Every change to Instar is tested on our own machines before it merges. One machine is in charge of that test line: it decides what to test next and what may merge. We call that holding the lead. Normally the Studio holds it.

Sometimes the lead moves to another machine for a few minutes and then comes back. When it comes back, the Studio cannot be sure what happened while it was not in charge. So today it assumes the worst: it treats the main branch as possibly broken and stops all ordinary testing until it has re-tested the whole main branch, which takes about half an hour when it passes first time and much longer when it does not.

## What went wrong

This happened three times in two days. On Saturday morning ordinary testing waited 132 minutes, and the Studio spent about two hours re-testing the main branch three times, because an unreliable test failed twice on the way.

That morning the main branch was exactly the version the Studio had itself tested and passed forty minutes earlier, plus one automatic version-number change. There was nothing new to distrust, but the rule never looked.

## What changes

The Studio already keeps a note of the last version of the main branch that it tested and passed.

When the lead comes back from another machine, the Studio still closes merging at once, as today. Then it looks at the main branch three times over two minutes. If what it sees each time is exactly the version it last passed (or that version plus one automatic version-number change), there is nothing untested, so it goes back to the healthy state it was in before and ordinary testing continues. The Studio can do this only once for each version it has passed, and never if it was in the middle of its own re-test when it last stopped. The re-test is not dropped: it runs about two hours later in the background, without stopping anything, unless a new change has merged by then and brought its own re-test.

In every other case nothing is different from today and the full re-test comes first: if the main branch has anything on it that this machine has not passed, if the Studio cannot read it, or if the Studio was not sure the main branch was healthy before the lead moved.

## Why this is safe

Each version of the main branch has an identifier that stands for its entire contents. If the identifier matches the one the Studio passed, the contents are the ones it passed, exactly. The Studio relies only on its own earlier test result. It does not trust anything another machine says, and it does not rely on what it remembers seeing before it lost the lead.

The three looks over two minutes exist because one look can occasionally return an out-of-date answer. Until all three agree, merging stays closed.

## How it rolls out

It starts in a watch-only mode: the Studio records what it would have done and still behaves as today. A deliberate handover is planned for the first change window after the build, so there is a real case to read. If the Studio makes the right call there, it is switched on for our own test line, and later for everyone. One setting turns it off again without a restart.

## What it is worth

On Saturday morning it would have saved one half-hour re-test of a version that had already passed, and kept ordinary testing going for about an hour that was instead spent waiting. The rest of that morning's stop came after a new change merged, which needed its own re-test anyway.

Over the last week the lead moved away and back 14 times. Ten of those stopped ordinary testing, for about 19 hours in total, and at most two of the ten are cases this rule helps: the Saturday one, and a six-and-a-half-hour stop on Monday 23 November that looks the same but is not yet confirmed. Once the cause of the lead moving is fixed, this rule will rarely be needed and stays as a safeguard.

It would not have changed Friday night's 80-minute stop. That night the main branch had one change on it that the Studio had not yet tested, so a re-test was genuinely owed.

## What it does not do

It does not stop the lead from moving. Two other pieces of work do that: finding out why the Studio loses the lead, and stopping the Mac Mini, which cannot test, from picking it up.

It also does not help when a different machine takes over for real, because that machine has no test results of its own to rely on. That case stays as cautious as it is today.
