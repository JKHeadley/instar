# The server does less of the same work twice

**Change class:** correction — corrects: observed: a report (2b29b527) of 22 December 2026 of two jobs that stood as running for about 19 hours after their session was gone, with 500 skipped runs; four mornings since 22 December 2026 on which the same three lapsed audits were announced and nobody acted; on 25 December 2026 the server read the whole archive of finished evolution items at every sign of life of another machine, although each machine is asked for news only every 15 minutes; since 24 December 2026 a server reported three times that one read of its failure cases held it for several hundred milliseconds; on 25 December 2026 89 of the 100 stored faults of a server were one feature, so the list reached back only seven hours — surface: the job scheduler and the audit register of the project and the exchange of finished evolution items between machines and the comparison of failure cases between machines and the stored list of faults of a server

These five small changes share no file and are tested together.

A scheduled job of your agent could stand still for hours, because its last run was still noted as running although it was over. The server now looks for such entries every five minutes, also when nothing else is waiting, and lets the job run again. A job that is really running is left alone.

The project keeps a list of audits that must be repeated. Three were late, and the same notice came every morning without anybody acting. Their owners decided to drop them. They now stand on a second list with the reason and with what nobody checks any more. The other four stay.

If you run your agent on several machines, they exchange an archive of finished improvement ideas every 15 minutes. To see whether it was time, the server read the whole archive every half minute for each machine. It now looks into a small file first. What is exchanged, and how often, has not changed.

If you run your agent on several machines, they compare their notes about serious mistakes, and before that everything secret is removed. The agent did this again and again for the same note and could stand still for more than half a second. It now does it once. What is exchanged has not changed.

Your agent keeps a list of the last 100 things that did not work as they should, and regularly looks for patterns in it. If one thing failed again and again, it filled the list within hours and everything else was lost. Now the oldest entry of the most frequent cause leaves first, so the rarer ones stay.

To undo all five, revert the change.

## A dead job entry is cleared also when nothing else waits

Your agent does some things on a timetable, for example a short health check every few minutes. So that the same job does not run twice at once, the server looks first: is the last run still going? If so, it skips this one.

That is right, as long as the note is right. In one case it was not. Two jobs that need one minute stood as running for 19 hours. Nothing was running any more. Every new run was skipped, 500 times.

The server has a check for exactly that. Every five minutes it looks whether the jobs noted as running are really there, and crosses out the dead ones. But it had a condition: it looked only if another job was waiting in the queue.

A skipped run does not join the queue. So the queue was empty, and the check never came. It is like a caretaker who looks for burnt-out lamps only when somebody is standing in the corridor.

Now the condition is gone. The check looks every five minutes. If no job is noted as running, it is finished at once and costs nothing.

It still crosses out only what is certainly over. If a job runs, or if the server cannot tell, the note stays.

We do not know for certain why those two notes stood so long. But whatever leaves such a note behind, it no longer blocks a job for a day.

To undo the change, revert it.

## Three dropped audits stop being announced every morning

The project keeps a list of audits that must be repeated after a number of days. When one is late, a daily notice tells its owner. That is useful for an audit that finds something.

Three audits on the list were late, and the same notice came every morning. Nobody acted on it. The owners were asked to choose: do the audit today, or say why it is no longer needed. All three chose to drop it.

The first looked for places where the program shortens a text before a model judges it. A check now looks for the usual form of that on every commit. The second looked for word lists that guess what a person meant. A test built from that audit now looks for new ones. The third looked at the records of decisions made by models. Its last run wrote down gaps and repaired none, and repeating it takes most of a day.

The three are not marked as done. They stand on a second list, called retired, each with the reason and with what nobody checks any more. If one of those faults is ever reported, it is a bug with an owner. Anyone can put an audit back by moving its row.

The four other audits stay on the list, and the daily notice still works for them.

## The archive is not read for a machine that is not due

Your agent keeps a list of ideas for improving itself. What is finished goes into an archive. If you run the agent on several machines, they show each other their archives, so that nothing gets lost.

Each machine is asked every 15 minutes. But every half minute the server checks whether the 15 minutes are over. That is fine, a look at the clock costs nothing.

Only it did not look at the clock. It took the whole archive from the shelf, read it from the first to the last page, and found on the last page: not yet. Half a minute later it did the same again, for every machine.

The waiting times have long stood on a small note beside the archive. Now the server reads the note first. If it says not yet, the archive stays on the shelf. If the note is missing or cannot be read, the server takes the archive as before, so nothing is ever guessed.

To undo the change, revert it.

## A failure case is cleaned once per pass

Your agent keeps a file for every serious mistake. If the same thing happens again, another sheet goes into the same file. If you run the agent on several machines, they compare these files every ten minutes.

Before a sheet leaves the house, everything secret is blacked out. That is important and stays.

Only the agent did it in a roundabout way. For every single sheet it first blacked out the whole file from the beginning and then the sheet. With a file of fifty sheets it went through the whole file fifty times. During that time it could not do anything else, sometimes for more than half a second.

Now it blacks out the file once and then each sheet once. What comes out is exactly the same, letter by letter. It is only finished in about half the time.

Next time it begins again from the start, so a change in a file is never missed.

To undo the change, revert it.

## One repeating fault does not push out the others

Your agent keeps a small notebook. Whenever something does not work as it should, it writes a line. The notebook has 100 lines. When it is full, the oldest line is rubbed out for the new one. Every few hours the agent reads the notebook and looks for things that keep going wrong.

That works well as long as many things each write a line now and then. But one day one thing wrote the same line every few minutes. After a few hours it had almost all of the 100 lines. Everything else that had gone wrong was rubbed out, although it was only a few hours old.

Now the agent looks first who has the most lines when the notebook is full. That one gives up its oldest line. So something loud can only push out itself. The quiet notes stay until it is really their turn.

Nothing else changes. The notebook still has 100 lines and looks the same.

To undo the change, revert it.
