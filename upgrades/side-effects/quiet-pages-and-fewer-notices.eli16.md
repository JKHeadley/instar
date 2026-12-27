# Pages left stay quiet, no notice for answered questions, and a start test with its own programs

**Change class:** correction — corrects: observed: on 27 December 2026 a full test run was red with no failed case, because a dashboard page drew itself again after it was gone (“document is not defined”); in December 2026 people got the notice that an answer was held by the outgoing message check, mostly after they had been answered; on 27 December 2026 the complete run at GitHub after #5451 went red, because one test looked for an installed Claude program and that machine has none — surface: ten pages of the dashboard after an answer was given and the notice about unanswered messages in Telegram and one test file, tests/e2e/detached-server-runtime-alive.test.ts

These three small changes share no file and are tested together.

After you answer something, a dashboard page reads its list again. It no longer does this when you have already left the page.

If your agent has already answered you, you no longer get the notice that an answer was held. If you truly have no answer after half an hour, you get one reminder in plain words.

One of our own tests expected a Claude program on the machine that runs it. Now the test brings along what it needs.

To undo all three, revert the change.

## A page that was left does not draw itself again

The dashboard has many pages. When you answer something on a page, for example you decline a request, the page says "Declined." and about a second later it reads its list again, so you see the new state.

That second is a small timer. Until now the timer did not care whether you were still there. If you had already gone to another page, the old page read its lists once more, for nobody. You did not see it, because every page has its own place on the screen and the old place was gone.

It did cause one real problem. Our tests open such a page, decline a request and then take the page away. If the timer ended just after that, the page tried to draw with nothing to draw on. The test program reported an error, and the whole test run counted as failed, although every single test had passed. That happened on 27 December 2026, in the run of a change that had nothing to do with it.

Now each of these pages asks first: am I still shown? If yes, it draws itself again as before. If not, it does nothing.

Three other pages already asked this question. Ten did not, so all ten got the same small line.

For you nothing changes. The pages look the same, say the same and refresh the same.

A new test checks both halves: while the page is shown the late timer still refreshes it, and after the page was left nothing is read any more.

## No notice about a held answer when you were already answered

Before an answer goes out, a check reads it. If something is wrong with it, the agent gets it back together with the reason, writes it better and sends it again. You do not have to know about that.

Until now you did hear about it. As soon as an answer was sent back, the question was opened again, even if you had long been answered. A little later a notice came: an answer was held and has not been delivered. That sounded as if something was missing, and mostly nothing was.

Now a question that was answered stays answered. The agent still learns at once why its text was stopped.

If your question truly has no answer yet, the reminder still comes, only in plain words: “I haven't answered your last message yet.” It comes once and at the earliest thirty minutes after your message, so that the agent has time to send the better version. If you wrote several messages, the first one sets the time and one reminder speaks for all of them.

One gap stays on purpose: a session that only wrote “got it”, whose answer is then stopped and that ends in the same moment, tells nobody. A program cannot tell “got it” from a real answer, and the wrong notices were the greater harm.

To undo the change, revert it.

## The test of the detached start brings its own programs

When you start the server by hand, it goes into the background and keeps running there. A test makes sure that it uses the right Node and the right folder. For that it calls the real start command. A small recorder stands in for the program that would start the server, so no second server ever starts.

But the start command does one more thing first: it looks whether a Claude program is installed. All our own machines have one, so nobody noticed. The machines at GitHub have none. There the command stopped with "Claude CLI not found", and the complete run on main turned red.

The command is right to stop: without such a program an agent could not work. Only the test was not complete. It forgot to bring along what it needs.

Now the made-up settings of the test name both programs. For Claude they name the Node that is running the test anyway, because it is there for certain. It is never started as Claude; the command only looks whether it exists. For tmux they name the recorder.

The test checks the same two things as before: the server starts in the chosen folder, and with the Node of the agent.

To undo the change, revert it.
