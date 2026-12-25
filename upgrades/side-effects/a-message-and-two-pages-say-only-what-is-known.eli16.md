# A message and two pages say only what is known

**Change class:** correction — corrects: observed: a report of 24 December 2026, confirmed on the current code, that a failed scheduled script is announced as a missing sign-in only because the script contains the word AUTH; on 25 December 2026 the page said "Only you can reach this agent." while a machine had not answered; on 25 December 2026, in a trial with made-up promises, the page said "Nothing is waiting on you." while a promise outside the filter waited — surface: the message about a scheduled script that failed several times and the first line of the page "Who can reach me" and the headline of the page Promises

These three small changes share no file and are tested together.

If a scheduled script of your agent failed several times, the message about it could say that an account needs to be signed in again although something else was wrong. The message now names a cause only if it is really known. If you have to sign in, it still tells you.

The page "Who can reach me" could say "Only you can reach this agent." although one of your machines had not answered. In that case it now says "At least 1 person can reach this agent.", and the same for larger numbers. When every machine has answered, the sentence is the one you know. Nothing changes about who has access.

With a priority filter on, the Promises page could say that nothing was waiting on you although another promise was. The headline now names the filter and says how many others wait. Tap "All" to see them. Without a filter the page is the same as before.

To undo all three, revert the change.

## The message about a failed script names a cause only if it is known

Your agent has small scripts that run on a timetable. If one fails several times in a row, you get a message. It says why, so that you know whether you have to do something.

How did the server know why? It read the error text and looked for words. If it found "login" or "auth", it wrote: the account needs to be signed in again.

The trouble is what stands in that text. For a script it begins with the script itself, from the first to the last line. And nearly every one of these scripts contains the word AUTH, because it shows its key to the server. So the word was always there, whatever had gone wrong.

It is like a doctor who reads the patient's address instead of the symptoms, and finds a broken arm because the street is called Arm Street.

Now the server looks at facts. Did the clock stop the script because it took too long? The system says so. Did the script itself write that a sign-in is missing? Then the message says that. In all other cases it says only that the job could not start or finish, and asks you to have it looked into if it goes on.

That is less than before, but it is true. Nobody signs in again for nothing.

To undo the change, revert it.

## "Who can reach me" says at least when a machine is silent

One page of the dashboard answers a simple question: who can reach this agent? It asks every machine the agent runs on and adds up what they know.

Sometimes a machine does not answer. The page knew that and said so in its small second line. But the big first line went on as if nothing were missing: "Only you can reach this agent." It is like counting the people in a house, finding one door locked, and calling out that nobody else is home.

Now the first line is as careful as the second. While a machine is silent, it says "At least 1 person can reach this agent." When every machine has answered, it says "Only you" again. Larger numbers work the same way, "At least 3 people". If the page says that anyone can reach the agent, that stays, because one more answer could not change it. Nothing changes about who can reach the agent; only the sentence does.

To undo the change, revert it.

## A priority filter does not hide what waits

The Promises page lists what the agent has promised, and says in large letters whether something is waiting for you. You can show only one priority, for example "High".

The large sentence looked only at what the filter let through. It is like asking whether there is post, and hearing "no", when only the red envelopes were looked at. With the filter "High" and one normal promise waiting for you, the page said "Nothing is waiting on you." This was found by a trial on 25 December 2026. Nobody has reported it.

Now the page counts first and filters afterwards. It says "Nothing with high priority is waiting on you, but 1 other promise is." If something waits on both sides, it says that too. A line under it names the filter: "Showing open promises with high priority." It stands there even when no such promise is left.

The small mark under the headline still counts only what the filter shows, like the list it leads to. Promises closed this week are listed whatever the filter is.

To undo the change, revert it.
