# A session that changes its account keeps its conversation more surely

## What Changed

When a session moves to another account and its start with the conversation does not come up, the agent now tries once more with the conversation before it starts without it. It says that a session has ended only after three looks in a row. The log also says how the ended session looked.

## What to Tell Your User

When your agent moves a session to another of your accounts, the conversation is kept more surely. If the first start does not work, it tries once more before it begins without the conversation.

## Summary of New Capabilities

None. This is a correction.

## Evidence

To be looked at after the installation: how often a move ends as "resume-second-try-kept" and how often as "resume-failed-started-fresh", and what the new log words say about a session that was called ended. If they say that its window is still open, even three looks were wrong. The cases use invented accounts and conversations. They cover a second try that keeps the conversation, a second try that fails and is followed by one fresh start, a live session that has taken over and is left alone, a session that is only slow to appear, three looks that all say ended, a second start that hangs and is stopped before the fresh one, the start text of a move that is not typed twice, and the time limit of a move by request.
