# Milestones can name a measured target, open goals show no zero, app timing is documented

**Change class:** capability — ladder: not applicable: a new check within the judgment of projects that exists, chosen for each step and open only when every machine supports it

These three small changes are tested together.

A milestone can now say "this number must be reached". The server looks up the target and the checks itself, so the reviewer sees exactly what was agreed, and nobody can write down a passing result by hand.

If nobody has chosen a goal yet, the page now says on which day it will be set and no longer shows a zero. If the last measurement failed or is old, the page says so.

The reference now explains how to see where an app loses time and how to read the measurements of a project.

To undo all three, revert the change.

## A measured milestone can be checked against its own target

Suppose a gate should open faster without missing anyone. An early step may allow more time than the final goal. The reviewer sees exactly how fast that step must be and how many missed entries are allowed.

A milestone could describe a performance target without giving the reviewer the actual threshold or the checks that guard against a misleading improvement. The project response includes a definition hash. The server uses it to look up the step’s target, direction, sample size, age limit and every counter measurement for both review questions.

An unknown or changed rule leaves the milestone open. A rule too long to show in full also waits. A preliminary review can happen before there is a passing measurement. Projects keep their existing checks unless they choose the new type. Each reading must stay valid for at least fifteen minutes.

Only the machine running the measurement programs can provide evidence. The check stays unavailable until every machine understands it. Reading the rule adds no remote request. The existing server record and reviewer control completion. A project cannot declare a passing measurement by writing its own result.

The regression cases take the hash from the response, verify a step distinct from the final goal, reject a wrong hash and recheck the evidence before a final ruling.

To undo the change, revert it.

## Project measurements show when a reading is old or a goal is still undecided

Imagine that you are counting how often a door opens on time. You have started collecting examples but have yet to agree on the goal. You can see what was measured, who counted the examples and how many were left out.

A placeholder target could look like an agreed goal. An earlier reading could still look current after the measurement stopped working. The page checks the latest measurement first. It explains a failed or old reading, labels a goal that is still due and leaves the placeholder value out of the overview and the work list.

If the planned day has passed, the page says the goal was due. A sample that is too small or too old stays grey even while the goal is undecided. No dates or targets are chosen for a project. The page cannot repair a measurement program.

The machine that collected the measurements supplies the record. The page uses the data already returned by the project service and adds no extra wait. The existing permissions and ownership checks still apply.

The cases cover stale and unreadable measurements, the day boundary, manual counts and the absence of a placeholder target. Eight pictures use invented data across phone and desktop widths.

To undo the change, revert it.

## The reference explains how to check app delays and project measurements

When an app feels slow, you may want to know how much time it spent waiting for the server. The server already records that information. The reference now explains where to find the timing summary and which key you need to read it.

A phone can also report how long an action took inside the app. The reference explains how a signed device sends a report and how the owner can read the results. These are separate measurements. A long wait inside an app can have a different cause from a slow server response.

The project section explains how to look up measurements and what happens when the service is unavailable. The command guide explains that running `instar helper pause` on a computer that lends capacity for tests stops its current test work and refuses new work. It also shows how to pair a phone.

The change updates two reference pages. It gives nobody new access and changes nothing about what the app records. You do not need to change any settings.

To undo the change, revert it.
