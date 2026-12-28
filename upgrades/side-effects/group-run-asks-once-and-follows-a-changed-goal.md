- **Harm:** Before an autonomous run may end, the server looks for documents the run made and did not finish. When it found some, the person got a list of file names and was asked to approve them. Nobody can answer that without knowing the work, and many of the files were older than the run. When a run was stuck, the person got two messages for it, full of words from inside the work. And when the person changed the goal in the conversation, the run went on being judged by the goal it had begun with, so it could not end.
- **Smallest change:** Lists of files go to the log and to the session itself, never to the person. A file counts only when it changed since the run began. A run that is stuck sends one message, and that message names the one decision or the one missing thing, with a link if there is something to open. A run that ends with work of its own still open says so once: how many pieces, no names, and that the person can ask or have it go on. The goal of a running run can be changed, but only on a message of the person that the server itself has received. A run that works by day and has written nothing for three hours is asked, in its own session, to write a sentence or two itself.
- **Left out on purpose:** The time at which a run ends, a stop, a pause and the check for unfinished documents stay. A run still cannot make its own goal easier. The approval with the PIN and the approval in the person's own words stay as they are. The question that the approval in words asks still names its documents; that is not part of this change.

# Side-Effects Review — Group: a run asks for one clear thing, sends no lists of files, and follows a changed goal

**Version / slug:** `group-run-asks-once-and-follows-a-changed-goal`

**Change class:** correction — corrects: observed: read in the conversations of running agents on 27 December 2026, an autonomous run that could not finish sent the person a long list of file names, most of them not made by this run, and a run whose goal the person had changed was still judged by the old goal — surface: the messages of an autonomous run and the decision whether it is finished

## Summary of the change

A person hears one clear need instead of lists, and a goal changed by the person is the goal that counts.

## Composition

The single member is upgrades/side-effects/run-asks-once-and-follows-a-changed-goal.md, with its plain record upgrades/side-effects/run-asks-once-and-follows-a-changed-goal.eli16.md and its release fragment upgrades/next/run-asks-once-and-follows-a-changed-goal.md.

## Decision-point inventory

Is this message a change of the goal? Only a message that this server received itself, live, from the confirmed operator of the conversation, after the run began and after the last change. Whether the new goal fits the words is left to the judge, who sees every step. Did this run make this file? Yes when it changed since the run began. May a stuck run stop? Only when it names one need that somebody outside the work can answer.

## 1. Over-block

A goal that the person changed on another machine than the one that runs the work cannot be registered yet. The run then ends at its time as before.

## 2. Under-block

If the stop hook is cut off between reporting the end of a finished run and removing the run's file, the sentence about open work can come a second time. The server checks who wrote and when, not whether the new goal says the same as the words. The judge looks at that before the run may end.

## 3. Level-of-abstraction fit

Simplest sound route: The words of the message are taken where the server receives it, and the goal is changed in the one record that the judge reads.

## Framework generality

The stop hook runs where a framework has one. For a run that is driven by the framework's own goal loop, the new goal is sent into that loop too, and the answer says so if that failed.

## 4. Signal and authority

Only the person's own message opens the way to a new goal. An agent's report that the person said so is not enough. The change never makes a run longer and never gives it more rights. The message with the list of files, which the approved design of this check asked for, becomes one sentence with a number; the session and the log have the list, and the text of that design is changed separately. See docs/signal-vs-authority.md.

## 4b. Judgment-point check

No judgment is made. No model call is added.

## 5. Interactions

Stands on the change that lets a run say only once that it stopped. The check of what a run may leave open, the approval with the PIN and the approval in words read the same record.

## 6. External surfaces

No page is changed. Two messages for a stuck run become one, the list of files is gone from the conversation, and a run that leaves work open ends with one sentence about it.

## 7. Multi-machine posture

The goal can be changed on the machine that runs the work and has itself received the person's message. Where another machine receives the messages of the conversation, the change is refused with that reason and the refusal is written into the log.

## 8. Rollback cost

Reverting brings the lists and the two messages back and removes the route. A goal changed until then stays in its record; nothing has to be repaired.

## Conclusion

A run asks one thing that can be answered, and it follows the person when the person changes the goal. To be looked at after the installation: no message of a run to a person holds a list of files. For fourteen days the refusals of a changed goal on a machine that does not receive the messages of the conversation are counted in the log; if there is one, that case gets its own change.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. Earlier goals and the words they were changed on stay in the record of the run and go with it. At most the last twenty messages are kept for this.

## Evidence pointers

tests/unit/scope-accretion-sweep.test.ts, tests/unit/AutonomousProgressHeartbeat.test.ts, tests/unit/autonomous-stop-hook-notify.test.ts, tests/unit/autonomous-stop-hook-completion-discipline.test.ts, tests/unit/autonomous-stop-hook-scope-accretion.test.ts, tests/unit/autonomous-skill-checkbox-task-list.test.ts, tests/unit/CompletionEvaluator-completion-discipline.test.ts, tests/unit/write-domain-registry.test.ts, tests/integration/scope-accretion-routes.test.ts, tests/e2e/scope-accretion-lifecycle.test.ts, tests/e2e/autonomous-completion-discipline-lifecycle.test.ts. To be looked at after the installation: no message of a run to a person holds a list of files. For fourteen days the refusals of a changed goal on a machine that does not receive the messages of the conversation are counted in the log; if there is one, that case gets its own change.

## Seen before

- **Searched:** every message that the stop of a run, the check for unfinished documents and the judge of a finished run send to a person, and every place that reads the registered goal.
- **Who calls it:** the stop hook of a session, the route that judges a finished run, the route for the approval in words and the check every minute.
- **Reused:** the record of the run, the way the server already takes the person's own messages for an approval, the existing judge, and the notice into a session. One route is new, no store and no timer.

## Constitution check

The check was run on this record on 27 December 2026, against 113 standards. The run named nine points; all are answered here.

- **The state, not its symbol.** Kept as a limit. The age of a file proves only that it did not change before the run began. A file that somebody else changed meanwhile is still counted, as before this change. It costs the session a look and no longer reaches a person.
- **Coherence between machines.** Right as a limit, and written here. On a machine that has not itself received the person's message the goal is not changed, and the reason is said. Taking another machine's word for it would open the way this check closes. Each refusal is in the log and is counted for fourteen days; one is enough to build the missing part.
- **Intelligence infers.** Kept. The server decides nothing about the meaning. It asks only who wrote, where and when, and the judge reads every step of the goal with the words before the run may end.
- **Work stops on its exit test.** Kept. The end time of a run is not touched by this change, with or without a changed goal.
- **One need for a stuck run.** Kept. Two decisions that belong together are one question. If there are really two, the first answer starts the work again and the second question follows. A list of needs is what nobody could answer before.
- **A report on a cadence.** Kept. The agent's own rhythm of reports stays. The reminder is only for a run by day that has written nothing for three hours, and it goes to the session, not to the person.
- **One or two sentences.** Kept. The reminder asks for little so that it is written at once. A session that has more to say writes more.
- **Never cut data silently.** Kept. The last twenty messages of the person since the run began are kept so that a goal can be changed on them. An older one is refused with a reason, and saying it again is enough. The words of every change that was made stay in full.
- **No deferrals.** Kept. What the approved design wanted, that no run leaves work open in silence, stays: the person hears it in one sentence. Only the list and the second entry go. The text of the design is changed as one separate change with its own owner and a day, because a stamped design is not edited inside a change of code.

## Second-pass review

**Reviewer:** No Security Stalls, a session that did not write the change, read the whole code and then the differences after the repairs on 27 December 2026.

**Verdict:** CODE PASS on 28 December 2026 on head f68908c8f04c6f09c47edfcf248ce14b50d67dee, read on 27efd583, which holds the same lines. The code was read on 27 December; since then one report of the update step got its earlier name back, and the change stands on a main that holds the change before it; two invented numbers were changed.

1. A short yes of the person would have replaced a clear goal by the agent's own words. The judge now sees every step of the goal, and a message that does not itself change the goal leaves the earlier one in force.
2. A run driven by the framework's own goal loop would have kept the old goal there. The new one is sent into that loop, and the answer says so when that failed.
3. On a machine that does not receive the messages of the conversation the change cannot be made. The refusal says so and is written into the log.
4. A difference without a word about it would have confused the session. The answer now says which goal counts.
5. The end time, a stop and a pause cannot be changed this way. Checked.
6. A run that ends with work left open now says so in one sentence, in place of its usual last line. No answer of the server, or a wrong one, gives the usual line. Checked at every end. It can come twice only if the hook is cut off between two lines; the record says so.
