# A check and three pages say what they know and what is missing

**Change class:** correction — corrects: observed: a report of 24 December 2026, shown on the current code, that the scheduled capability check prints "no drift" when the server refuses or gives no answer; on 25 December 2026, in a trial with made-up plans, the filter "Paused" stayed on without a button after the last paused plan had resumed, and the list said that no plan is there; on 25 December 2026, in a trial with made-up machines, the page said "No overdue unpushed work found" without any limit while a machine had not answered; on 25 December 2026, in a trial with made-up runs, a finished run was gone from the history of its job after 50 newer skips — surface: the scheduled job that checks the list of what an agent can do and the lists of the page Plans and the first line of the page Repositories and the page Schedule, the sheet of a job

These four small changes share no file and are tested together.

An agent regularly checks whether the list of what it can do is still true. If the server refused or did not answer, the check still reported that nothing had changed. It now ends as failed. If something has changed, it names it and no longer ends as failed.

On the page Plans you can show only the paused plans. When the last paused plan went back to work, the button disappeared but the filter stayed on, so the list looked empty. Now the filter goes together with its button. The filter for finished plans works the same way.

The page Repositories could say "No overdue unpushed work found" although one of your machines had not answered. It now adds "on the machines I could check", or "so far" while the search is still running. When every machine has answered, the line is the one you know.

A job that was skipped 50 times in a row lost its last finished run from its history. That run now always stays in the list. If older entries are left out, one line says so.

To undo all four, revert the change.

## The capability check says when it could not check

Your agent keeps a list of what it can do. A small job compares this list with the truth a few times a day and says whether something has changed.

For this it asks the server twice. First: please look again. Then: what is different?

What happened if the server did not answer? The job tried to read four numbers from the answer. It found none, and wrote down zero each time. Zero new, zero gone, zero changed. Its report was: nothing has changed. And it ended as a success.

It is like a night watch who finds the door of a building locked, cannot get in, and writes in the book: all quiet inside.

Now the job says it honestly. If the server refuses, if the answer is empty, or if the numbers are missing, the job ends as failed. A job that fails several times in a row is reported to you in the usual way.

There was a second fault, and the test found it. When something really had changed, the job should list the names. But in the shipped script quotation marks were lost, so it printed only the numbers and ended as failed. Now the names are there.

If nothing has changed, you see no difference. The words are the same as before.

Agents that already exist get the new script with the update, but only if nobody has changed the old one. A changed script stays as it is.

To undo the change, revert it.

## A filter on the Plans page goes when its button goes

The dashboard has a page with all the plans the agent is working on. A row of buttons above the list lets you see only some of them, for example only the paused ones.

A button is there only when it is useful: no paused plan, no button "Paused". But the page remembered your choice longer than the button lived. You tapped "Paused", the plan went back to work, the button went away, and the choice stayed. From then on the page said "1 plan in flight" and right under it showed an empty list. It is like wearing sunglasses that you can not take off, because somebody has put away the case.

Now the choice goes together with its button. When nothing is paused any more, the page shows all plans again. As long as the button is there, your choice stays. And if the page once can not read the list, it forgets nothing.

To undo the change, revert it.

## Repositories gives the all clear only for what was checked

The dashboard has a page about the folders with the agent's work. It asks every machine: is there work that exists only on you? If that machine broke, the work would be gone.

Sometimes a machine does not answer. The page knew that, but wrote it only inside a closed section that you have to tap. Its big first line said "No overdue unpushed work found", as if every machine had been asked. It is like a guard who checks three of four doors and reports that the house is locked.

Now the first line says what was really checked: "No overdue unpushed work found on the machines I could check." If the search on this machine is still running, it says "so far". If something is flagged and a machine is missing, it says "At least 2 things". And if one of the reports is an older one, it only says how many things are flagged in the reports, because some of them may be done by now. When every machine has answered, the line is the one you know.

To undo the change, revert it.

## The last finished run of a job stays in its history

Each scheduled job has a sheet with its history. It lists when the job ran and when it was skipped, for example because a usage limit was reached.

The list keeps the newest 50 entries. A job that is skipped often fills it with skips, and its last real run fell off the end. It is like a visitors' book with one page, filled by people who only rang the bell: the last real guest can no longer be found. The sheet still said when it was and that it succeeded, but no longer how long it took. "Show all" did not show it either. This was found by a trial on 25 December 2026. Nobody has reported it.

Now the last finished run always stays, as the last entry of the list. A failed run counts too, because it did finish. A run that still goes on does not count.

The list also says when it is not complete: "Only the newest 50 entries and the last finished run are listed." For a job with more than 50 runs it says "Only the newest 50 entries are listed." When nothing is left out, the line does not appear.

To undo the change, revert it.
