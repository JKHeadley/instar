# Agreed reports are really sorted, and a busy disk no longer holds the server up

**Change class:** correction — corrects: observed: a report whose owner agreed to send it is received and kept, but the sorting starts from another list that such a report never enters; five test files of the package threadline-mcp skipped themselves in every run, and one of their cases had expected an outdated reply without anybody noticing; on a running installation the server stood still for up to several seconds while a slow disk confirmed new lines of its journal, and among the slow steps by night this was the largest single one — surface: the sorting and the readiness review of feedback reports and the release workflow of the package threadline-mcp and every page, chat and program that waits for an answer of the server at that moment

These three small changes share no file and are tested together.

If you agree to send a report about a problem, it is now really looked at. The list of the agent that sorts it notes only that a report came, when, and of what kind, never a word of it. If you take your report back, reading stops, also in the middle, and an answer that comes later is thrown away.

threadline-mcp is a small program of its own, with which another assistant can exchange messages with an Instar agent. Five of its test files stepped aside in every run, because parts were missing. Now they run right before the little program is published, and if one fails or steps aside, nothing goes out.

The server used to stand still while a busy disk confirmed the newest lines of its journal, at times for seconds. In that time no page opened and no chat was answered. It now goes on with its work, and the disk confirms in the background. A line still counts as safe only after the disk has said so.

To undo all three, revert the change.

## A report its owner agreed to send reaches the sorting

When somebody has a problem with their agent, it can offer to send us a report. The person sees the exact text and decides. If they say yes, the text travels to us and is kept in a locked place.

Before we switched this on, we tried it with an invented report. It arrived, it was kept, and then nothing happened. The part that sorts reports works from a list, and this list was filled only by an older way of sending. Nobody had joined the two.

Now each report with a yes gets a line in the list. The line says that a report came, when, and of what kind. It does not hold a single word of it; the words stay in the locked place and are read there each time.

That matters for taking a report back. When the words are gone from the locked place, nothing of them is left in the list. And if a report is taken back just while it is being read, the reading stops and what came out of it is thrown away.

For example, think of a lost property office. The things are in the cupboard, and the book says only: one umbrella, Tuesday. The office had filled its cupboard, but nobody wrote in the book, so nobody looked in the cupboard.

To undo the change, revert it.

## The package threadline-mcp is tested before its release

threadline-mcp is a small program of its own. With it another assistant can exchange messages with an Instar agent. We publish it separately, and it has its own tests.

Five more test files do something more valuable: they start the finished little program, start a real Instar agent beside it, and let the two talk. To do that they need the parts the little program is built from. Our test computers do not have those parts. So the five files looked around, saw that something was missing, and politely stepped aside. In every single run. A test that always steps aside looks exactly like a test that has nothing to complain about.

Meanwhile Instar learned to encrypt its replies to a paired partner. That is an improvement. But one of the ten cases still expected the old, unencrypted reply with its warning, and nobody noticed that it no longer fitted.

Now the ten cases run at the right moment: right before the little program is published. If one fails, or steps aside, nothing goes out. The case with the reply now looks at both kinds: an older Instar without encryption, where the warning must appear, and today's Instar, where it must not.

If you only use Instar, you will notice nothing.

## The server keeps answering while the disk confirms its journal

The agent's server keeps a journal: short lines about what happened, for example on which computer a conversation runs. It writes new lines several times a second, if there are any.

Writing a line into a file is quick. But a file is only really safe when the disk says so, and a busy disk can take seconds for that. Until now the server stood still and waited for this answer. In that time no page opened and no chat was answered.

Now the server writes the line and goes on with its work. The disk confirms in the background.

One thing must not change: the server has to know which lines are really safe. For that it keeps a mark that says "safe up to here". This mark still moves only after the disk has answered. If the disk says no, the mark stays where it is, the fault is recorded, and no line is written twice.

When the server is closed, it still waits until everything is safe. After a crash it repairs its journal at the start, as before.

Three places in the server read the journal and wrote out the newest lines before. They only need to see these lines, so they no longer wait for the disk either.
