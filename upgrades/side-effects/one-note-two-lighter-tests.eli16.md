# One projects note a day, and steadier tests

**Change class:** correction — corrects: observed: on 2026-12-23 one projects list was submitted five times and delivered three times (Telegram messages 158682, 158687, 158693); two tests failed eight times between 12 and 23 December 2026 on a fixed time of their own — surface: the Chief of Staff daily note, and one time in each of two tests

These three changes belong to different parts of the program and share no file. They are tested together, because one long test can serve all of them.

## The projects note goes out once a day

**What this is about.** Once a day the Chief of Staff sends the owner a note about the tracked projects: what looks finished, what needs an answer, what could not be checked.

**What went wrong.** On 23 December the owner got the same list three times, at 10:43, 11:25 and 11:59. The sending service was short of a permit, so it kept the message and delivered it a little later. It told the note's code "not sent". The code believed that and handed in the same list again at a later check. It had nothing written down until the third one was reported as sent.

**What is new.** The code writes down the attempt before it sends. That attempt uses up the day, whatever the answer is, also when the server restarts in between. So the same list is handed in once a day.

**The second part.** The same questions had stood in the note day after day. The owner said on 6 December that a question left unanswered in two reports should be dropped. Now a question leaves the note after two delivered notes. Only notes known to be delivered count. A note that was held and arrived later counts too: the code finds it in the conversation's history and writes its Telegram number on the record, so one message counts once. The question stays on the project's page. It comes back in the note when the owner does something on that project, or when the project stops waiting and later waits again.

**What stays the same.** All other lines of the note. The sending service is not touched.

**The price.** If a note truly fails to go out, the next try is the next day. The same holds for a note about a parked project.

**What there is to decide.** Nothing. Undoing the change brings the old behaviour back.

## One test file builds its git repository once

One of our test files checks the part of the product that tidies up old working folders. For that it needs a small practice project with three such folders: one finished, one unfinished, and one with unsaved changes.

Until today it built this practice project from nothing, again and again, for 21 different checks. Each time it started a dozen small programs.

Now it builds the project once and gives every check its own copy. Each check can still delete and change what it likes, because it only touches its own copy.

Nothing was made easier: the same 101 checks run, with the same expected answers. On our computer the file needed about half the time.

This does not make a whole test run end sooner, because other files take longer than this one. What it gives is less load: about 240 small programs fewer are started in each run, so the tests beside it have a little more room.

The product itself is not changed.

## Two tests no longer fail on a fixed time

Two of our tests looked at a clock when they should have looked at the thing itself. On a quiet machine that worked. On a busy machine everything takes longer, and the tests said "broken" although nothing was. That happened eight times in twelve days, and two whole test runs were lost with it.

**The first** waits for two notes from a small job. The waits may take longer on a busy machine, but the test had a clock of its own that rang after one minute. That clock rings after two minutes, like that of the others of its kind.

**The second** makes sure the agent stays free while a helper clears away old folders. It allowed a pause of one second. Now it compares the pause with the time one real clearing takes in the same run. If the agent did the clearing itself, it would stand still at least that long, and the test still fails. This was tried out. On a very fast machine the old second stays the limit, so the test is never stricter than before.
