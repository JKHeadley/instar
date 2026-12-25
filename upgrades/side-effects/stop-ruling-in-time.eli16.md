# The stop check gets its ruling in time, a hold ends on its date, the public page names what exists, and eleven unconnected parts say so on their pages

**Change class:** correction — corrects: observed: 115 different reports from 12 agents since 2026-12-16 say that the ruling of the stop check ran past its limit of 8 seconds — surface: a turn end gets its ruling instead of passing unread

These four small changes share no file and are tested together.

When an agent wants to stop working, a small check asks a language model whether this is a good moment, or whether something is still to be done. If no answer has come after a while, the agent may stop and nobody has checked it. Until now that limit was 8 seconds. On one agent more than half of the answers in two days came later, and twelve agents reported the same. The check was running, but often its answer came too late to count. The limit is now 14 seconds. With the measured times about 4 of 100 answers would still be late, instead of 54. Only a turn whose answer is late waits longer, never more than six seconds.

The second change is about waiting. A change can be held back from testing until a date. Until now that date only triggered one reminder, and the hold went on. Two changes were still held one and two days after their dates. Now the hold ends on its date, the change takes its place in the line again, and the session that set the hold gets one message. Approval before landing stays as it is.

The third change corrects a public page. The page exo3 of the website praised a part, the crash-loop pauser, that was removed on the same day. It now names command guards, which every agent has. The page looks the same as before.

The fourth change touches only the documentation. Seven pages and the README described eleven parts of the program as working, although nothing uses them. Two of them are about safety. Each part now carries a plain remark: written, not connected yet. Whether a part is connected or removed is decided by its owner.

## The stop check waits long enough for its ruling

When an Instar agent wants to stop working, a small check asks a language model: is this a good moment to stop, or is there still something to do? The answer is called a ruling. It keeps an agent from quitting in the middle of its work.

The check cannot wait forever, because the person would wait too. So there is a limit. If no ruling has come by then, the agent may stop, and nobody has checked it. Until now the limit was 8 seconds.

That was enough when it was set. Today it is not. On one agent we measured 14,897 rulings in two days. More than half of them needed longer than the time the model gets. Two other agents measured the same thing on their own, and since 16 December twelve agents have reported it. So the check was running, and costing its price, but often its answer came too late to count.

Now the limit is 14 seconds. With the measured times, about 4 of 100 rulings would still be late, instead of 54 of 100.

What does it cost? Only a turn whose ruling is late waits longer, by about two and a half seconds on average and never more than six. When the ruling comes quickly, the turn ends at once, as before.

We could also have made the ruling shorter, because long answers take the most time. But then the model would be asked something else, and its rulings could change. One larger number is the smaller step.

Some things stay as they are. An agent that has set its own limit keeps it. The highest allowed limit is still 20 seconds. And the page with the numbers still does not count a late ruling as an error, which is a separate fault.

There is no new setting. To undo the change, revert it.

## A hold with a date ends on that date

Changes to the program are tested one after the other in a line. Sometimes a change must wait, for example because another one has to come first. A session can then put a hold on it: the change leaves the line and is not tested. When it sets the hold it can give a date on which the waiting should end.

Until now that date did very little. When it passed, one reminder was raised, and then the hold simply went on. On 24 December 2026 two changes were still held back, one and two days after their dates. Nobody had decided that. They were just forgotten.

Now the date means what it says. Once an hour the program already looks at all holds. If the date of one has passed, it ends the hold in the same way as a session would: the change goes back to its place in the line. The session that set the hold gets one message, so nothing starts unnoticed. If the change must still wait, that session sets a new hold with a new date.

Two kinds of hold stay as they were. A hold without a date lasts until somebody ends it. A hold that also puts a stop sign into the title of the change does not end on its date. There only a reminder comes, because only an ordinary release takes the sign away again. This is rare: 29 of 1,663 holds since the end of November were of that kind. But the two holds that stand today are both of that kind, so for them the date still only brings a reminder.

A change to the basic rules of the project never depends on such a date. It cannot land without the approval of the owner, whether it is held or not. That was checked and did not have to be added.

## The public page names command guards, not the removed pauser

The Instar website has a page called "exo3". It lists the protections that keep an agent safe when something goes wrong. One of them was the "crash-loop pauser". It was meant to pause a scheduled job that fails again and again. No record shows that it ever paused a job, and on December 24 it was removed from Instar.

The page still named it in two places: once in a sentence and once on a small tile. A visitor could think that Instar has this protection.

Now both places say "command guards" instead. These are checks that stop a dangerous command, such as deleting a whole folder, before it runs. Every Instar agent has them, and the project's front page already names them.

Nothing else on the page changes. The six tiles stay in the same places with the same look. No program code is touched, and agents behave exactly as before. If the text turns out to be wrong, one revert brings the old words back.

## Eleven parts that nothing uses say so on their pages

A large program collects parts that somebody wrote and nobody ever plugged in. That alone does no harm. It does harm when the documentation describes such a part as if it worked, because then readers rely on it.

On 24 December 2026 the list of unused parts was compared with the public pages. Eleven parts stood there as working, on seven pages and in the README. Two of them are about safety. One page said that a machine's key is changed as soon as the machine is removed, so that old secrets can no longer be read with it. That does not happen today. Another page said that every start checks whether an agent has split into two with the same name. That check never runs.

The others are less serious: a shared way to hand over a login, a second safeguard against double answers, a view of the load of several agents on one machine, a helper that decides which identity is the right one, two pieces of the self-repair, a second way to move a conversation between machines, a rescue process for Slack, and a watcher that compares two sets of settings.

Each of the eleven now carries one plain remark: written, not connected yet. The description stays, because it says what the part is for. Whether a part is connected, kept or removed is decided by its owner; a tracked note with a date asks for that decision.

Nothing in the program changes.
