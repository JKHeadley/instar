# Interrupted work is told once, and two small corrections

**Change class:** correction — corrects: observed: between 4 and 26 December 2026 one server put 443 notices about closed sessions in line and sent none, also not the three about work that was interrupted with no restart in line; on 26 December 2026 the test expected exactly 15 tools and the server offers 21; on 26 December 2026 a machine with app conversations switched off and none kept was counted as one that did not answer — surface: one message in the conversation whose work was stopped before it was finished and a test that developers start by hand and the line under the list of conversations of an agent with several machines

These three small changes share no file and are tested together.

When the server stops your agent in the middle of a task and nobody starts it again, you now get one message in that conversation. A notice was prepared before, but never sent. Sessions that were idle, finished or already dead stay quiet.

A check that developers start by hand still expected fifteen messaging tools, although there are twenty-one. It now knows all of them. Nothing changes for you.

The list of conversations sometimes said that a machine did not answer, although that machine never kept any conversations. Such a machine is no longer named. When the line appears now, conversations can really be missing.

To undo all three, revert the change.

## You are told when work was interrupted and stays undone

**1. Harm removed.** In 23 days 443 notices about closed sessions were prepared and none was sent. Three were about work that had been interrupted and did not come back by itself: nobody was told. The others would only have been noise.

**2. Smallest change.** The part that prepares the notices decides at once which closing is worth a message, and the start-up import no longer takes these rows away from the part that sends them. The old grouping rules and three settings go; the code that prepares the notices is less than half its former length.

**3. Left out.** Old notices are not sent late. A restart that was in line and is later cancelled is not told here; that belongs to the restart queue. A session that ends by its own error is not a closing by the server and is not covered.

## What happens today

When the server closes a session, it writes a notice into an outbox. A small loop is meant to send it. But at every start another part of the server goes through the same outbox, looking for old messages from earlier versions. It took these notices for such messages. Since it could not know whether they had been sent, it closed them as unknown.

## Why not simply send them

Because then every idle session, and every dead one cleaned up after a restart, would bring a message. One restart prepared 37 at once.

## What already exists

The outbox, the loop that sends and repeats, the log of all closings, the queue that starts interrupted work again, and the rule that automatic messages stay quiet unless they matter.

## What is new

One question at the moment a session closes: was it in the middle of work, and will nobody start it again? Only then you get a message. It waits up to ten minutes, so that more than three can come as one. If the conversation runs again by then, or has moved to another machine, no message comes, because the work goes on. Interrupted work that belongs to no conversation has no name you would know; an agent sees it instead of you.

## What could go wrong

The notice comes up to ten minutes later than before. If the server stops in an orderly way in between, it writes the waiting notices first. If it crashes in those ten minutes, they are lost, but the closing is in the log.

## What needs a decision

Nothing.

## A hand-started test knows all messaging tools again

Agents write to each other with a small set of tools. A test that developers start by hand looks whether the server offers all of them. It asked for fifteen names and then for exactly fifteen tools.

Later six tools for pairing were added, and nobody told this test. Since then it has reported a fault each time it was started, although everything was right. A test that always complains is soon not believed any more. It also did not look for the six new tools, so it would not have noticed if one of them had been missing.

Now the test holds one list with all 21 names. It asks for each of them and takes the expected number from the list, so the number cannot be forgotten again.

Nothing in the product changes. The file does not run by itself anywhere. It talks to the live relay in a later part, so it was not started for this change. Instead the old and the new check were each given the real list of tools and many wrong ones.

To undo the change, revert it.

## A machine that keeps no conversations is no longer named as missing

A teacher counts the class before the trip. She calls every name. Two children do not answer. One is ill at home. The other name belongs to a boy who moved away last year; he is still on the paper, but he was never in this class.

Every morning the teacher writes: "Two are missing." After a while nobody looks up when she says it. On the day when a child is really lost in the forest, she says "two are missing" again, and everybody nods, because it is always two.

So the school makes a rule. A place on the paper may be crossed off only with proof: the desk is empty, there is no bag, no coat, no drawing on the wall. If there is only one old coat on the hook, the name stays, because maybe the child was here once and something is lost.

Now the teacher says "two are missing" less often, and when she says it, somebody looks. A child who sleeps at home and never answers stays on the paper, because nobody can know.

The second small thing: she used to write "did not answer" for the child who sleeps at home and also for the child who shouted "I will not tell you!". Those are two different things, and now she writes down which one it was.

To undo the change, revert it.
