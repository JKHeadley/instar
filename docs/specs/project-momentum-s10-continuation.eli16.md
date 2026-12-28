# Project Momentum, Part 10, in plain words

## What this is

Momentum watches every project. When a project's session finishes a turn and leaves work undone, with nothing real holding it up, Momentum nudges it to carry on. Part 10 does three things:

- It makes sure a session never gets two nudges at once. That covers Momentum's own nudges, the older backup checker's, and the Chief of Staff's restarts.
- It keeps a productive session moving at every turn end, with no waiting in between.
- It times how long a stalled session actually waits for its next step.

## What the owner approved, and how this part reads it

On 28 November at 17:35 the owner replied "Yes" to a decision page that asked: "Should we go ahead with this direction?" Part of that direction was "project sessions that keep going on their own."

That page approved a direction, not a particular mechanism. On 29 November at 09:48 the Chief of Staff ruled that the reading below fits inside it, so the owner does not need to decide anything new.

**The session decides, through the records it already keeps.** Momentum reads them at the end of every turn, straight away:

- **Done**: the step's check passed, so the step is done. No nudge.
- **Parked**: the session recorded a wait, with a reason. No nudge for what the wait covers.
- **Keep going**: the turn ended and a next step is still ready, whether or not this turn got something done. Momentum sends the next step at that turn end, not on a timer. Whether the turn made progress only changes how soon the next nudge is allowed.
- **Wait, don't nudge, when the session isn't really stuck.** A turn can end while a helper task the session just started is still running. That task will wake the session by itself when it finishes, so Momentum waits up to an hour for it instead of nudging. Tasks that never finish, such as a server left running, get that wait only once, and never if they started before the last turn. When the owner has just written to the session, Momentum waits 5 minutes in case he writes again. A nudged turn that ends while such a helper is still running isn't held against the project. A short timer is only a backup in case that first try gets lost.

Momentum never reads the session's chat text to decide. A session that writes "I'm parked" without recording a wait still gets nudged.

## How long the next step really takes

- **A first stall**: the next step goes out within seconds of the turn ending.
- **A session that is getting work done**: when a nudged turn made real progress and then stopped with more work ready, the next nudge goes out at that turn end, within seconds, as long as that turn lasted more than about a minute. That holds for up to 24 steps a day. Momentum schedules it right at the moment the turn ends. It doesn't wait for some later check to notice. Progress only counts toward this fast lane if its own timestamp shows it happened after the nudge arrived and before the turn ended, with a 30-second margin for clock differences. Anything it can't place in time gets the ordinary pace. For a productive chain like this there is no 30-minute wait at all, so the Chief of Staff's "no 30-minute wait" holds.
- **Some cases still wait.** A stall after progress that did not come from a nudged turn waits until an hour after the last nudge, for up to 10 of those a week. After that it waits a day. A session that was nudged and did nothing waits a day, then two, and after three nudges the project goes to the Chief of Staff. That last one is on purpose.

The new measure starts timing at every stall, not just the ones that got a nudge, so a stall that never got an answer still counts. It shows how long open stalls have been waiting, and what share of stalls were still unanswered after 30 minutes. That share is the direct test of the 30-minute gap. A stall the owner had to answer himself counts as unanswered. The Chief of Staff reviews it after 20 stalls.

## The problem with nudges today

After a nudge goes out, Momentum checks a few minutes later whether it worked. That check is a guess today. A message from the owner can look like the nudge landed when it didn't. A nudge stuck in the session's input box can look lost, so another is sent, and both arrive together. And three different senders can nudge the same session without knowing about each other.

## What changes

- **Proof from the session's own record.** Every nudge carries a tag. When a turn ends, Momentum looks for the tag in what the session received. The tag only counts if the machine running the session has its own note that it delivered that nudge, made before delivering it. A session typing a tag itself proves nothing.
- **One nudge at a time, decided in one place.** The machine running the session keeps a single "one nudge in flight" slot for it. Every automated nudge has to take the slot first. That includes Momentum's nudges, the backup checker's, the Chief of Staff's restarts, and anything added later. The slot frees up only in two ways:
  - The record shows the nudge arrived.
  - The machine checked the input box twice, a few minutes apart, with the session idle, and the nudge wasn't there.

  If the screen still looks busy for a few seconds right after a turn ends, Momentum trusts the record that the turn has ended, so the next nudge isn't skipped. A sender that took the slot and then stalled can't come back later and send. Its turn is gone. Each nudge's final result is remembered too, so a late retry of a nudge that already arrived sends nothing. As soon as the record shows a nudge arrived, it counts as answered, so the next step in a quick run of turns is never held back. Each stop gets its own identity from the turn that caused it, so two quick stops in the same minute each get their nudge. A stop that is processed twice by mistake still gets only one. Before deciding a nudge never arrived, Momentum makes sure it has read the session's log right up to that moment.
- **The backup checker goes through the slot too.** It used to send its nudges and press Enter on its own. Now it asks the server for everything, every time, for every project, including ones Momentum doesn't watch yet. The server decides at that moment how to handle it, so the checker can never act on out-of-date information.
- **A stuck nudge becomes a repair job, never a second nudge.** The existing tool that presses Enter on stuck text gets its chance first. If the nudge is still stuck when it finishes, a repair starts straight away. The same happens if the input box can't be read three times in a row. The agent clears the box, but only when it holds exactly the nudge and nothing the owner typed. If that doesn't work, it restarts the session with its history. Anything the owner had typed is put back in line first, so it reaches the restarted session and isn't lost. A stuck input box is something an agent can fix, so it never becomes a card for the owner.
- **The slot moves with the session.** If the session moves to another machine, or the agent's job moves, the slot goes too. After an unexpected takeover, the new machine types nothing until there is a firm record that the old machine can no longer type. Then it checks its own input box. If that record doesn't arrive within 10 minutes, a repair is requested. A nudge can't be sent twice because one machine didn't know about the other.
- **One nudge is one nudge.** A Momentum nudge goes out through the Chief of Staff's restart path, so it carries two tags. They are now recorded as one delivery, not counted as two.
- **Switching off waits for the slot.** If this part is turned off while a nudge is still in flight, nothing else is sent to that session until that nudge has arrived or been cleared. The backup checker keeps seeing that session as "still settling" until then, so it can't fall back to pressing keys on its own. If the session's log becomes unreadable for good, the agent restarts the session after about 9 minutes, keeps the owner's pending messages, and records the nudge as "outcome unknown". A stuck switch-off becomes a repair job for the agent, never a second nudge. A separate record of every actual send, matched to the session's turns, checks that nothing was ever typed twice into one turn.
- **Missing information means wait, never send.** If a record can't be read cleanly, or hasn't arrived yet, Momentum holds back. A doubled nudge can't be taken back.
- **Codex projects without the turn log stay as they are.** Some Codex setups can't see the session's turn log. Those keep today's behaviour until the log is available, rather than getting stuck.

## Safeguards

Everything stays off until Momentum is switched on, and until every one of the agent's machines runs a version that understands this part. Until then, nudges work exactly as they do today. Turning it off goes back to today's behaviour, and nothing is deleted. An older version that meets the new records simply skips them. The measure of success is how often two nudges land in one turn (target zero), together with the stall-to-next-step times.

## What is still not covered

- Some stalls still wait an hour or a day, as described above.
- Codex projects without the turn log keep today's risk of a doubled nudge.
- Messages sent into a session by other agents are not counted as nudges, though they are recorded as sends.
- For Codex sessions, Momentum can't yet see helper tasks, so it relies on a rougher check.
- A session can't mark a step done just by saying so. Its check has to pass.
- Turning this part off can briefly hold a session's next step while an in-flight nudge settles.
- Rollback has been checked only against the most recent older version.
- In the rare case where a session's log is lost for good, the owner's latest message may be delivered twice after the restart. That is preferred over losing it.
- If the message queue is switched off, a nudge stuck in a session that is being switched off waits for the repair job.
- A productive turn shorter than a minute doesn't get the fast lane, because its progress can't be timed safely. Its next stop is still noticed at once. But if it comes less than an hour after the last nudge, that next nudge waits until the hour is up.
- If the server is down, nothing presses Enter on a stuck input box any more, even for projects Momentum doesn't watch. The alarm to the Chief of Staff names each stuck box so it gets fixed right away.

## What the reader needs to know

No new owner decision is asked for here. The owner's "Yes" approved the direction, and the Chief of Staff ruled on 29 November that this reading fits inside it. A session that keeps getting work done now gets its next step at every turn end, with no 30-minute wait. The other cases above still wait, and the measurement will show how often.

## Gap found during the build (29 November)

The build review found one narrow gap, now recorded as Known gap 13. When the repair clears a stuck nudge from a session's input box, a message pasted in that exact instant could be cleared with it. The window is only a few milliseconds. Owner messages are logged, so a respawn waits whenever one arrived, but a message lost this way is not recovered automatically.

A stalled project using Momentum gets another try after half an hour. The following waits are one hour, two hours and then four hours each. Only a wake that arrived counts. At three the Chief gets one private notice. You do not need to unblock the project. Verified progress starts the sequence over. If you paused the work or it is waiting for something specific, that still comes first.
