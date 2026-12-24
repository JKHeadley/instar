# Three failures that were none

**Change class:** correction — corrects: observed: on 2026-12-24 the log called 111 of 145 compaction recoveries failed although the user already had an answer in every one of them; on the same day one server logged 17 times, every 30 minutes, that renaming a topic failed, and never why; and on 6 and 7 December 2026 the server gave up 3 of 3 throttled sessions and restarted them on another login, although in 2 of them the model had already answered — surface: the outcome of a compaction recovery, the renaming of a Telegram topic, and the recovery after a server-side throttle or API error

These three changes share no file and are tested together. In all three the server called something failed that had gone well.

When the memory of a session is shortened, the server looks whether a person still waits for an answer. When nobody waited, it did nothing, which is right, but it wrote that the recovery had failed. Now it says that there was nothing to recover.

An agent asked Telegram every half hour to give a topic the name it already had, and took the answer for a failure. Now that answer counts as done, and every other failure says why.

After a busy moment of the service the server asks a session to continue and looks whether that helped. It looked in a folder that does not exist, so it gave up although the session was at work again. Now it finds the right file, and a real answer of the model counts.

There is nothing to set.

## Nothing to recover is not a failure

A long conversation does not fit into the memory of an agent for ever. From time to time it is shortened to a summary. We call that a compaction. Sometimes an agent then forgets that somebody is still waiting for an answer. So the server looks after each compaction: did the user write last, or did the agent? If the user wrote last, it reminds the agent.

If the agent wrote last, there is nothing to do. The server did nothing, which was right, but it wrote a warning into its log: failed. On 24 December this happened 111 times in seven hours. We compared each one with the saved conversation. In all 111 the agent had already answered.

It is like a smoke alarm that beeps "fire not put out" each time there is no fire. After a while nobody listens, and the one real fire is missed.

Now the server uses three different words. "Recovered" means the agent went on. "Nothing to recover" means that nobody was waiting. "Failed" means that something really went wrong, for example that the session no longer exists. It says "nothing to recover" only when it has read the last real message and that message came from the agent. If it can read no message at all, it still says failed, because then it does not know.

One small thing gets stricter. If a session disappears while the server waits for a quiet moment, that used to count as recovered. It now counts as failed.

Nothing is sent more often or less often than before. To undo it, revert the change.

## A topic that has its name is renamed

An agent has its own chat rooms in Telegram, called topics. One of them is for the Chief of Staff. If the owner gives the Chief of Staff another name, the agent renames the topic. To rename it only once, it writes down the name it gave last.

An agent can run on several computers. When another computer takes over, it learns which topic it is, but not which name it was given last. So it asks Telegram to rename the topic, to be sure. The topic already has that name. Telegram does not answer "fine, done" to that. It answers with an error: nothing was modified.

The agent took every error for a failure. It wrote "rename failed, will retry" into its log, wrote nothing down, and asked again half an hour later. On 24 December it did so 17 times. It is like a painter who is told "this door is already blue", notes "failed", and comes back every half hour with a brush.

Now the answer "nothing was modified" counts as done. The name is written down and the agent stops asking.

There was a second fault: the log never said why a rename failed. Therefore we could not read Telegram's answer afterwards; we conclude it from what the agent had stored. Now every other failure is logged with its reason, and the secret key of the bot is cut out of that line. Such a rename is still tried again, as before. To undo the change, revert it.

## A throttled session that answers has recovered

Sometimes the service that runs the model is too busy and turns a request away. The agent then sits still. The server waits a little, says "please continue", and looks whether that helped. It does this up to six times. If nothing helps, it tells the owner that it cannot get through, moves the agent to another login and restarts it.

To see whether it helped, the server looks into the diary of the conversation. But it looked on a shelf that does not exist, so it never found a diary. It had to believe that nothing helps. In December this happened three times out of three. In two of them we can show that the agent had long been at work again, once after eight minutes and once after two and a half. It was disturbed five more times and then restarted for nothing.

Now the server asks for the diary by its exact number, on the shelf of every login.

There is a trap here. The server used to say "it works again" as soon as the diary got longer. But its own "please continue" is written into the diary too, and so is the next error. With the right shelf alone it would have said "Back online" to an agent that still sits still. So it now looks for one thing only: a real answer of the model, written after the trouble began. It also looks before each nudge, so an agent that has started again by itself is left in peace.

If the server does not know the number, or finds no such diary, all stays as it was. To undo this change, revert it.
