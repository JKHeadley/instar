# The server starts tmux once where it started it twice

**Change class:** correction — corrects: observed: on 2026-12-24, 18:05 to 18:10 Pacific, the server of one machine started tmux 648 times in five minutes only to ask whether a session exists, 3.7 seconds of standing still — surface: the server answers while many sessions are open

These three small changes share no file and are tested together.

All sessions of the agent run inside a program called tmux. To learn something about a session, the server starts a small tmux command and waits for the answer. While it waits it can do nothing else. One question is cheap, but in five minutes of one evening one server asked 648 times only whether a session exists. That was almost four seconds in which it answered nobody.

The first change is about a watcher that looks every ten seconds whether a text was typed into a session and never sent. It asked whether the session exists and then read its screen. If the screen can be read, the session exists. Now it reads first and asks only when there is no screen.

The second change is about the check whether a session is still alive. It also asked twice, and the second answer proves the first. Now the first question is asked only when the other gives no proper answer. The verdict stays the same.

The third change takes a step away. Before every message the server read the screen and counted the lines, because with more than 10,000 lines it wanted to send only a pointer. A screen shows a few dozen lines, so that never happened. The counting is gone, and messages arrive as before.

## The watcher for stuck input asks tmux once per session

Imagine a caretaker who walks past eighteen workshops every ten seconds. He wants to know whether somebody has written a note and forgotten to hand it in. So far he did two things at every door. First he rang the bell to ask: "Is this workshop still there?" Then he looked through the window to see the desk.

The first question is silly when the second one follows anyway. If he can see a desk through the window, the workshop is there. He only needs to ask when the window shows nothing at all, because then the workshop may have closed for good, and he must cross it off his list.

Ringing sounds cheap, but our caretaker can only do one thing at a time. While he waits at a door, nobody in the whole house gets an answer from him. On one evening we counted 648 such rings in five minutes. That was almost four seconds of waiting, for a question whose answer he saw a moment later through the window.

Our program is the caretaker, the workshops are open conversations, and the window is the text on their screen. From now on it looks first. Only when there is no text does it ask whether the conversation still exists.

What he does with a forgotten note does not change. He reads the same desk, waits the same time before he acts, and never disturbs anybody who is working. A closed workshop is still crossed off the list.

If this turns out to be wrong, we go back to the old order in one step. Nothing is written down anywhere that would have to be cleaned up.

## The check whether a session is alive starts tmux once

Imagine a night porter in a large house. Many times an hour somebody asks him: "Is the person in room twelve still working?" So far he always made two calls. First he called the switchboard: "Does room twelve exist?" Then he called the room: "What are you doing?"

If somebody in room twelve answers the second call, the room obviously exists. The first call was wasted. He only needs the switchboard when nobody answers, because then there are two possibilities: the room was closed, or the line is busy.

That is the whole change. He now calls the room first. If he gets a proper answer, he is finished. If he gets silence, he calls the switchboard, exactly as before, and gives the same verdict as before.

Our program is the porter, and the rooms are open conversations. While he is on the phone, he can do nothing else, and everybody else in the house waits. On one evening we counted 648 calls to the switchboard in five minutes. About 150 of them came from this habit.

How do we know what a proper answer is? The room always says one word that means "still running" or "finished". We tried it: a room that is gone never says that word, it only gives an empty line. So an empty line is never taken as a sign of life.

There is one small price. If the telephone system itself hangs, the porter may wait twice instead of once before he gives up. His verdict stays the same.

We also thought about writing the answers down and reusing them for a few seconds. We did not do it. If a room was closed a moment ago, an old note would say it is still open, and that mistake is worse than one more call.

## A delivery no longer counts the lines of the screen

Imagine a letter carrier with a strange rule: "If the pile of letters in the box is higher than ten metres, do not put in the letter, only a small card." So before every letter he takes out a measuring tape and measures the pile.

But he only looks through the little window of the box. Through that window he can see a few centimetres, never more. He has measured thousands of times, and the answer was always the same: less than ten metres. The rule has never been used once.

Measuring also costs time. While he measures, everybody else on his route waits.

Our program did exactly that. Before it handed a message to an open conversation, it read the screen of the conversation, counted the lines and asked: "More than 10,000?" But a screen shows only what is visible right now, a few dozen lines. We tried it with a conversation that had printed 5,000 lines. The answer was 24.

So we take the measuring away, together with the rule that nobody could ever reach. The carrier puts in the letter as he always did. Everything else he checks stays: whether the conversation still exists, and whether the right program is running in it. If one of these checks says no, he keeps the letter and tries again later, as before.

Should we have repaired the tape instead, so that it measures the whole pile? We decided against it. In all this time nobody has been harmed by a long message. A rule that was never needed is not worth another program start for every message.
