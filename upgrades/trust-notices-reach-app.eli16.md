# Trust notices reach the app — the plain-English version

The owner can set how much the agent is trusted to do on its own, like whether it may delete email without asking. Sometimes the agent has to tell the owner something about those settings. There are three kinds of message:

- "Your approval was not applied in time, so it is cancelled."
- "I put a trust setting back to the last level you approved."
- "Agent cards will ask you again."

Until now these messages went only to the owner's private Telegram chat. If the owner uses only the Instar app on their phone, they never saw them. If the agent has no Telegram at all, the messages were simply lost.

Now each message also shows up once in the app's attention list, and the owner's phone gets one notification for it. Telegram gets exactly the same message as before, and nothing extra is posted there. If the same message comes up twice, the app keeps one entry and updates it instead of adding another.

One timing detail: the "I put a setting back" check runs while the agent is still starting up, before the part that sends phone notifications is ready. That notification now waits and goes out once startup finishes, instead of being lost.

If one way of reaching the owner fails, the other still works, and the failure is written to the log. The owner does not need to do anything.
