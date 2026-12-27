# A moved conversation keeps its engine, and one test no longer waits 70 seconds

**Change class:** correction — corrects: observed: on 27 December 2026 a Codex conversation that was moved to another machine in the middle of a step started there as Claude; in four runs on 27 December 2026 one of our own test files took 71 to 72 seconds, 70 of them waiting for a made-up program that never answered — surface: a conversation that moves to another machine goes on with the engine and model it was set to and the time of one test file

These two small changes share no file and are tested together.

A conversation can have its own engine, Claude or Codex. When it moved to another machine, that choice could arrive too late or not at all, and it went on with the wrong engine. Now the new machine asks first and waits a few seconds, and every machine keeps a copy of the choices, so that they are there when a machine is down.

One of our own tests waited 70 seconds for a made-up program that never answered. Now that program answers at once, and the test still notices the same fault.

To undo both, revert the change.

## A moved conversation keeps its engine

An agent can run on several machines, and a conversation can move from one to another. Each conversation can also have its own engine: some work with Claude, some with Codex.

That choice was kept only on the machine where it was made. When a conversation moved, the new machine asked the old one for it. But it did not wait for the answer. And in one case, when the move cut a session off in the middle of a step, it did not ask at all.

On 27 December this happened for real. A Codex conversation was moved in the middle of a step, and on the new machine it started as Claude. After about two minutes it was closed by hand and brought back.

There is a worse case. If the old machine is down, there is nobody to ask. On that day the standby machine knew the setting of only one Codex conversation of the main machine. Had the main machine failed, all the others would have come up as Claude.

The change does three things.

First, the restart after a cut-off step asks too, like the other ways.

Second, a session start waits for the answer, but at most five seconds, and only when an answer is outstanding. All other starts are as fast as before.

Third, each machine asks the others every ten minutes for the settings of the conversations they own, and also when a machine comes back. So a copy is already there when a machine fails. The newer setting always wins, and a machine never lets a copy change a conversation of its own.

If no answer comes and there is no copy, the session still starts, with the default engine. A person who writes must get an answer. But the session is now told so in its first message, and the log says it too. At the next start the right engine is used.

One small gap stays. A choice made in the last ten minutes before a machine fails may be missing in the copy.

There is no new setting. To undo the change, revert it.

## A made-up program in one test answers at once instead of after 70 seconds

Before a session starts, the manager asks the program two short questions: which version are you, and what can you do? A real program answers at once.

In one of our tests a small made-up program stands in for the real one. It knew nothing about these questions. It just kept running, and the manager waited until its time was up, once for each question. In tests these limits are ten times longer than usual, so that a slow computer does not spoil a result. Together that made 70 seconds.

Now the made-up program says at once that it does not know the questions. For the manager that is the same result as before: version not known. Only the waiting is gone.

The test still does its work. We took the repair out that it guards, and its three cases turned red, one for each kind of program.

To undo the change, revert it.
