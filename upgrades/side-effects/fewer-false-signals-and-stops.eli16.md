# A running agent gives fewer false signals and stops less

**Change class:** correction — corrects: observed: two reports of 19 December 2026 of one session summary that ascribed a suggestion to the user although it was never sent; five reports in the 14 days up to 25 December 2026 of trouble with the outside link, among them six failed starts and one refusal for too many requests; a report (59ee764c) of 25 December 2026 of 194 failed health checks in a row, about 16 hours, on a server that was well; on 25 December 2026 between 09:05 and 10:05 the server stopped 5 times for 1.1 to 1.7 seconds during the check for idle sessions — surface: the summary of what a session did and the repeated tries of the outside link and the port that scheduled scripts are told and the check for idle sessions

These four small changes share no file and are tested together.

A terminal can suggest a reply before you type anything. On the screen it looks faint, but the saved text loses that difference, so a summary of the session could present a suggested approval as something you had said. The open input box is now left out before the summary is written. A draft you typed yourself and have not sent is left out too. What you did send stays in.

Your agent can be reached from outside through a link that another service provides. If that service refuses, a few quick tries help when the trouble is short. After that the agent should ask only every 15 minutes, but every failed try started a new burst. Now it keeps to the 15 minutes until the link is back.

If the settings of your agent name no port, its scheduled scripts looked for the server at the wrong place. The health check then reported a failure at every run although everything was fine. The scripts are now told the right port.

Every two minutes your agent's server looks whether an open conversation is idle and can be closed. It read all of them in one go, and with many open the whole server stood still for one to nearly two seconds. Now it lets waiting work go first before it looks at each one.

To undo all four, revert the change.

## What stands unsent in the input box stays out of the summary

A terminal can suggest a reply before you type anything. On screen it looks faint, so you can tell it is only a suggestion. The saved text loses that difference. An assistant looking back over a session could read a suggested approval as something you actually said. Two reports described one such mistake. We found no evidence that the suggestion granted permission or triggered an action. The fix uses the lines around the open box to tell where unsent input begins and ends.

I leave drafts and suggested replies in the open Claude input box out of session summaries. I still include requests you sent.

This also leaves out a draft you typed yourself while it is still in that box. Other screen layouts and previous summaries stay as they were.

Reverting this change puts open input back into future summaries. No stored memories are rewritten.

## A failed slow try of the outside link starts no new burst

A tunnel lets a person reach an agent from another network. When a provider refuses to make a link, a few quick retries can help if the problem is brief. Once those have failed, sending a new burst every time a slow check fails creates more work for the same service. One installation reported six failed starts and a request limit. We cannot tell which requests led to that limit. This correction changes only how often the agent tries again during a long outage.

If a tunnel stays down, I keep checking every 15 minutes after the first retries. I no longer start another burst of requests after each failed check.

A link may return up to 15 minutes later during a prolonged outage. The initial fast retries stay in place. This does not fix a provider outage or guarantee that an address is reachable.

Reverting the change brings back bursts between slow checks. There is no file to convert or setting to undo.

## Scheduled scripts find the server

Your agent has a server, and little jobs that ask it every few minutes: are you well? For that they need its house number.

Usually the number is written in the settings. If it is missing, the server moves into house 4040.

But nobody told the jobs. They had a note from earlier times on which 4042 stood. So they rang at the wrong door, nobody opened, and they reported: the server is not there. One agent did that 194 times in a row, while its server was well the whole time.

This is bad, because this very job is meant to notice when something is really wrong.

Now the scheduler tells every job the right number. If it cannot read the settings, it says nothing instead of guessing.

So the jobs of your agent reach their own server again, also when the setting names no number.

To undo the change, revert it.

## The check for idle sessions no longer stops the server

Imagine a big house with one lift. Two guards go round every two minutes. The first one looks whether somebody is stuck. The second one looks whether a room is empty, so that the light can be switched off there.

Both had the same bad habit: they took the lift and kept it until they had seen all 29 rooms. Meanwhile nobody else could use it. This morning the first guard learned to step out before each room and let the waiting people go first. We measured again, and there was still a short stop every two minutes. It was the second guard.

Our server is the house, the rooms are the open sessions, and the lift is the one thread that does all the work. For each session the second check asks the terminal program about three short questions, and while it asks, the server can do nothing else. With 29 sessions that made up to 98 questions in one go and a stop of one to nearly two seconds.

The repair is the same single line. Before each room the second guard now steps out of the lift too. He looks at the same rooms, asks the same questions and uses the same rules.

This guard can do more than the first one: he may close a session that has been idle for a long time. So the place of the pause matters. It comes before he looks into a room, never between looking and acting. What he decides therefore rests on what he has just seen, as before. And before a session is really closed, a separate check asks all the questions again, also as before.

If something is wrong with the change, we take it back in one step. Nothing is stored.
