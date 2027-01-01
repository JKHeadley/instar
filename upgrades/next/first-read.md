# The first message of a Codex conversation no longer holds up the next ones

## What Changed

A person writes to an agent that runs on Codex. The agent answers, and the person writes again at once. Both are answered. Before, the third message could wait fifteen minutes, because the server had never looked at the place where the first answer stood. Now it is handed over as usual.

## What to Tell Your User

If your agent runs on Codex and you write to it twice right after the start, your next message is no longer held back behind one that was already answered.

## Summary of New Capabilities

None. This is a correction.

## Evidence

Where the server reads in the transcript of Codex whether a message was taken in, the next message of the conversation could wait up to fifteen minutes behind one that was already answered. Seen in a trial with invented people: the first message was answered, the second too, and the third stayed waiting. With the real store and the real reader of the transcript, and a stand-in for the terminal: a second message that comes before anybody looked no longer hides the first, both end as answered, and the next letter is typed. After a server restart a message of a person waits only until the text before it has settled, and not at once. Without the change exactly two of the 42 cases in the changed test file fail, each for the fault it names: the person after a restart is not let through, and the first message stays unread; with the change all 42 pass. The other 264 test files near the change ran on Linux; none failed, and three cases that need a program for speech were left out there. Types of the whole program are green. The cases use invented messages and no real Codex session. The fault itself was seen in a trial with the real server and a stand-in model; that trial is to be run again with this change.
