# A plain question about a pull request passes, and the idea review takes one small turn a week

**Change class:** correction — corrects: observed: from 22 to 25 December the command guard refused 253 commands in which a GitHub call stood beside a shell substitution, among them plain reads of pull requests that only named the field mergedAt or used a variable for the number; on 25 December 2026 one end-to-end test file held a test place for 92.1 seconds, nearly all of it waiting, one case after another; on 25 December 2026 the first full run of the weekly idea review was set to repeat every hour, and one project at its limit ended the run for the others; a file that reads the repair log stayed in the program after its last user was removed on 25 December 2026 — surface: command guard, reads of pull requests and runs and tests/e2e/presence-proxy.test.ts and src/ecosystem/EcosystemIdeaService.ts and that file is gone; the log, its writer and its checks stay as they are

These four small changes share no file and are tested together.

A guard looks at every command before it runs, so that nobody merges a change whose tests have not passed. It also refused plain questions such as when a pull request was merged, only because of the name of a field. Now it first checks that every GitHub call is a plain read and then takes such names as ordinary words. A real merge is checked as before.

One of the slow tests lets its cases wait at the same time instead of one after another. It checks the same things: that a standby message comes when an agent is quiet for too long, and that none comes when the agent has answered.

The agent looks at similar projects once a week to learn from them. Its first full run would have repeated every hour, one large project ended the run for the others, and it noted far more ideas than it could check. Now one project has its turn each week, and at most five ideas are kept and checked.

A part of the program that read an internal log for another part has been deleted, because that other part no longer exists. The log is still written as before, and nothing saved is lost.

To undo all four, revert the change.

## A question about a merge is not a merge

Change class: correction — corrects: observed: from 22 to 25 December the command guard refused 253 commands in which a GitHub call stood beside a shell substitution, among them plain reads of pull requests that only named the field mergedAt or used a variable for the number — surface: command guard, reads of pull requests and runs

An agent session often asks GitHub about its pull requests: which are open, which are merged, did the tests pass. A guard looks at every command before it runs. It must make sure that nobody merges a change whose tests have not passed.

A shell can also fill in a part of a command only while it runs. That part could turn out to be a merge, and the guard cannot see it beforehand. So it refuses such a command, unless every GitHub call in it is clearly a plain read.

Until now there was a second condition: the letters "merge" were not allowed to stand anywhere in the text. But the question "when was this merged?" uses a field with the name `mergedAt`. So a harmless question was refused because of its name. The same happened when a session went through a list of numbers one after the other, because the number stood in a variable.

Now the guard first checks that every GitHub call is a plain read. Only then it reads seven such names as ordinary words: `merged`, `mergedAt`, `mergedBy`, `mergeable`, `mergeCommit`, `mergeStateStatus` and `autoMergeRequest`. A plain variable may stand behind a read of a pull request or a run, because these reads have no option that changes anything.

A real merge, an action that is filled in only while the command runs, and everything the guard does not know are refused as before.

## The standby message test waits for its cases side by side

When an agent is busy and does not answer for a while, a short standby message says what it is doing. After some minutes a second one follows, and later a third that asks whether the agent is stuck. One test file checks all this with real timers that run much faster than in daily use.

The file has 44 cases. 28 of them have to wait: some until a message comes, some long enough to be sure that none comes. Until now each case waited alone. When it had finished, the next one began to wait. Together that was 92 seconds in every full test run, and all that time the file held one of the few places for such tests.

Waiting costs hardly any work, so several cases can wait at the same time. That was not possible before, because they shared four variables: the folder, the stand-ins, the proxy and the cleaning up. Now each case makes its own and clears it away itself. The test runner lets five cases wait at once, which is its normal setting.

No wait became shorter. A test that says "no message is sent" is only worth something if it waits longer than the message would have taken. Those waits are untouched, and so are all checks.

There is one new thing to keep in mind: a new case in this file must not share anything with another one. The file says so above the first case.

To undo the change, revert it.

## The review of similar projects takes one small turn a week

The agent keeps a short list of projects that are similar to it. Once a week it should look at them, note what they do well, and check whether that would help here too.

On 25 December it did this completely for the first time. The run worked, but it showed three faults.

First, it would not have waited a week. One of the projects is very large, and the agent wanted to read all of it, piece by piece, with a new piece every hour. That would have gone on for days.

Second, when that one project had used up its share, the whole run ended. The other projects were not looked at.

Third, it noted far more ideas than it could check. That night it noted eighty and checked five. A pile of ideas had grown that nobody had ever looked at.

Now there is one turn a week for all projects together. The project that has waited longest is next. In its turn the agent reads the most telling files first, notes at most ten ideas, keeps the best five, and checks those carefully. Best means: the other project really uses it and has tests for it. The rest is not kept.

If a project has nothing new, the turn goes to the next one. If a project uses up its share, only its own turn ends.

This has a price. A very large project is never read to its end, and with several projects each one comes up only every few weeks. That is enough for advice that nobody waits for.

The old pile is not deleted. It just is not picked up any more.

## A reader of the repair log that nothing used any more is gone

An agent keeps a log of the repairs it tries on itself. One part writes this log. Another part, the one this change is about, read the log and sorted its lines by the kind of repair, so that a third part could look for repairs that keep coming back.

That third part was removed earlier on 25 December 2026, because it was never switched on. The reader was left without anybody who asks it anything. The paper of that removal said so openly.

This change takes the reader away as well. We looked for its name in all program files, scripts, skills and tests, and found only the file itself. We also looked for places that load a file by a name put together later, and for lists that count such files. There were none.

The log stays, and so does everything that writes it. The writer still reads the end of its own file when it starts, so that the chain of its entries goes on; that is separate code and is not touched. No saved line is changed or deleted.

There is no test that fails without this change, and we do not pretend there is one: code that nobody calls cannot go wrong in a visible way. What the change saves is reading and upkeep, not running time.

To undo the change, revert it.
