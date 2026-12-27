# A skipped job says so, and a broken check is not called a quiet day, and a waiting question has its written rule

**Change class:** correction — corrects: observed: on 26 December 2026 a script job of the agent's own that printed "JOB_RESULT skipped" with its reason was stored as a success; between 21 and 26 December 2026 the run history of a job said "nothing to do, by its pre-flight check" five times although the check itself had broken; the design standard had no rule for a request that is still open when its chat is read, folded or cleared from view — surface: Work, Schedule, and the notice about a job that does not do its work and the run history of a job on that page and the written design standard

These three small changes are tested together.

The first is about small scripts that run on a schedule. A script with a good reason to do nothing can say so in one line, but nobody read that line, and the page showed a tick. Now such a run is stored and shown as skipped, with the reason, and it is neither a success nor a failure.

The second stands on the first and is about the small check that runs before some jobs. When the check itself broke, the history of the job still said "nothing to do". Now it says that the pre-flight check failed.

Another is a written rule for our pages: a question that waits for an answer stays within reach until it is answered, also when the chat was read or the question was put off. No page changes by it today.

To undo all three, revert the change.

## A script job can say that it skipped its work

An agent can have small scripts of its own that run on a schedule. Some of them have a good reason to do nothing for a while, for example because somebody set a pause. Such a script ends early, and without an error.

Until now Instar saw only that it ended without an error. It wrote down a success. The page showed a tick, and everybody believed the work was being done. Even when the script printed a line that said it had skipped its work, nobody read that line.

Now the line is read. When a script prints "JOB_RESULT skipped" with a reason, the run is stored as skipped, with that reason. It is not a success and not a failure. If the job had failed twice before, it still stands at two, and the page says "skipped after 2 failed runs".

The Schedule page shows it calmly: skipped, how long ago, and why. The red cross is kept for real failures. Before, the page put that cross on every skipped run of any job.

If the work is still not done some time after the job was due again, one notice a day says since when it has not done its work, and gives the reason of the last skip. If the job then stops running altogether, the notice says that instead. It goes to the session that owns the job, or to the fallback session. The person is told only when no such session is named, or when none can be reached.

The script has to say it. A script that prints nothing is still a success, because most scripts print nothing when all is well. And a script that looked and found no work to do should not say skipped: it did its job.

To undo the change, revert it.

## The run history tells a broken pre-flight check from one that found nothing to do

Some jobs begin with a small question: is there anything to do at all? A tiny check answers it, so that no session is started for nothing. Most of the time the answer is no, and that is fine.

Sometimes the check itself breaks. Then nobody knows whether there was work. The job does not start either, but for a very different reason.

The scheduler knew the difference. It used it for one thing only, a notice after three broken checks in a row. What it wrote into the history was the same word for both. So the page that shows the runs of a job said "nothing to do, by its pre-flight check" even when the check had fallen over.

Now the history keeps the answer. "Nothing to do" is shown only when the check said it. If the check broke, the line says that the pre-flight check failed.

Records from before this change do not carry the answer. They say only that the pre-flight check did not start the job, because nobody can tell any more which of the two they were.

The change also makes the scheduler a little smaller. It had a list in memory only to carry this one answer from one line of code to the next. The answer now travels in the record itself, and the list is gone.

To undo the change, revert it.

## An unanswered request stays within reach

An agent sometimes needs an answer from you. Such requests are collected in one list, so that none gets lost.

A page could still lose one without breaking any written rule. You open a chat with two questions, and the page counts it as read. Or you put one question off, and both disappear. The questions are still open, but nothing leads you to them any more.

The design standard is the list of rules that every page of this project is measured against. It now has a rule for this case. An open request stays within reach until it is really answered. Reading a chat, folding it away or writing something else in it does not count as an answer. If you put a request off, it waits in Later and comes back at the time you chose. If the request changes in the meantime, it appears again at once.

This change writes the rule down. It does not change a page, and it does not claim that all pages follow it already.

To undo the change, revert it.
