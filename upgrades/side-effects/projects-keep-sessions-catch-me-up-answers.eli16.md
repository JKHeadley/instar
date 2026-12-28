# Projects still going keep their session, Catch me up answers on every signed-in agent

**Change class:** correction — corrects: observed: on 27 December 2026 the session of a project that was still going was ended while it waited for a command of its own; on 27 December 2026 every tap on Catch me up said that the summary is unavailable, on an agent with app conversations only and on an agent whose Codex was installed but signed out; on 28 December 2026 a full test run was red by one case that has nothing to do with the change it tested, because the case read a log that was still being written — surface: the clean-up of idle sessions under pressure and the unread line of a conversation in the dashboard and one end-to-end test

These three small changes are tested together.

When your computer is busy, your agent ends sessions that sit idle. A project that is only waiting now keeps its session, and so does a session that waits for a command it started. It goes when you pause or finish the project, or when memory is critically short.

The button Catch me up tells you in two or three sentences what is new in a conversation. It now works for people who use their agent only through the app or the dashboard. Where no summary can be written, the button is not shown, and you jump to the first new message as before.

A test looked into a log while it was still being written and was red although nothing was wrong. It now waits for the whole line. The program itself does not change.

To undo all three, revert the change.

## A project that is still going keeps its session

Think of a big kitchen where many cooks work. When it gets crowded, a helper sends home the cooks who are just standing there.

One cook stood beside the oven and waited for the bread. The helper saw a cook who did nothing and sent the cook home. The bread burned.

Another cook was working on a wedding cake for three days. Between two layers the cook had to wait for the couple to choose a colour. The helper sent that cook home too, and the next one had to find out from the start how the cake was meant.

Now the helper looks at two things first. Is something in the oven that belongs to this cook? And does the board on the wall still show the cake as being made? If so, the cook stays.

When somebody writes on the board that the cake is finished, or that it is on hold, the cook may go home like everybody else. The helper reads the board once more right before saying goodbye.

Only when the kitchen is so full that nobody can move may the helper still send a waiting cook home. A crowded stove alone is not enough, for a cook who only waits does not use it.

To undo the change, revert it.

## Catch me up answers on every agent with a signed-in subscription

Imagine a hotel with a bell on every table. A small card beside it says: ring, and somebody tells you what you missed.

In some houses nobody ever came. The one who tells was hired together with the night watch, and these houses have no night watch. So the bell rang, and after a while a card came: sorry, not possible.

In another house two people could tell it. The first had lost the key of the house and stood outside. Still the bell always called that one, and because it may ring only once, nobody asked the second.

Now the one who tells is there alone, with or without a night watch. Before the bell calls somebody, one look shows who has a key today. And where nobody has one, no bell stands on the table, so nobody rings in vain.

What stays: ringing costs nothing extra, one ring is one answer, and what you missed is told completely or not at all.

To undo the change, revert it.

## A test waits for the value behind a flag, not for the flag alone

One test starts a scheduled job and checks that the program was really started with the effort level the job asked for. For that it uses a stand-in program that writes down the words it was started with, one word on each line. The test looks into that log until it sees the word for the effort level, and then reads the line behind it.

The stand-in does not write all lines at the same moment. Very rarely the test looked just between two lines: the word was there, but the value behind it was not yet. The test then read an empty value and was red, although the program had been started correctly.

That happened on 28 December 2026 beside a change that has nothing to do with it, and a whole test run was lost.

Now the test waits until the word and the complete line behind it are there. It still checks the same thing: if the level is wrong or missing, it fails. The program itself does not change, and nobody who uses the agent notices anything.
