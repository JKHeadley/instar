# A session left behind by a move no longer gives a second answer

An agent can run on several computers. A conversation belongs to one of them, and it can move. When it moves, a session for it may still be running on the old computer.

On 25 December 2026 at 14:13 such a left-behind session answered once more, although the conversation had already moved. The person had two answers from two places. A check that quiets the old session exists, but it runs only from time to time. In the minutes before, nothing stopped the second answer.

A first draft of the repair was too simple. It held the old session back as soon as a session on the new computer was running. But a session can run and say nothing. Then both would have been quiet, and the person would have waited for an answer that was already written.

So the server now asks three things before it holds a reply back. Is the sender really a session of a conversation that another computer owns now? Has the session over there answered the last message of the person? And has it received the text that would be held back? For the last point the server hands the text over itself and waits until it was typed in there.

If one of these is not certain, or takes too long, the reply goes out as before. Two answers are a nuisance, no answer is worse. Nothing is remembered between two replies, and when the conversation comes back, the session speaks again.

The protection follows the existing switch. While that switch is in practice mode, which is the default, nothing changes for anybody.

It can still come to two answers: in practice mode, and also when the arrival of the text is confirmed only after 15 seconds.

To undo the change, revert it.
