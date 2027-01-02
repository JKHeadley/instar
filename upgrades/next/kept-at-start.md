# A message written while the session is starting reaches that session

## What Changed

A person asks which lantern is blue. The session starts. Ten seconds later they ask which one is green. They read that the session is still starting. Then the session gets the first question, and after it the second one.

## What to Tell Your User

If you write to your agent in Telegram while it is still starting, that message now waits and is handed over when the start is done.

## Summary of New Capabilities

None. This is a correction.

## Evidence

A session that starts needs a while. A Telegram message that came in that time did not reach the agent. At a first start the person read "Session is still starting up — please wait a moment.", waited as asked, and nothing came. After a session had ended, or when a conversation had become too long, they read that the message was not delivered and had to send it again. Cases with the real Telegram reader and the real way into a session: no session yet, a session that had ended, a conversation that had become too long; two messages each time, once and in order. A start that fails keeps both. A session that dies before its first message is in. A message that stands in the recent conversation is not repeated, and one that is more than its words is. The line about waiting alone does not count as delivery. Without the change exactly twelve of the forty cases in the four changed test files fail, each on the missing hand-over; with the change all forty pass, and none of them was left out. Types of the whole program are green. The session is a stand-in, and the people and messages are invented. The trial on two computers that showed the fault has not yet been repeated with the change.
