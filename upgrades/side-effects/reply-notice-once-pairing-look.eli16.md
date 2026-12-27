# A notice about an undelivered reply is recorded once, and a look at a pairing asks nobody

**Change class:** correction — corrects: observed: on 26 December 2026 about 125 open notices about unconfirmed replies had been recorded about 18,400 times, each time by writing the whole notice list again; on 26 December 2026, in the code, reading the state of a pairing with another agent was sorted as a change and therefore waited for an approval; on 26 December 2026 the check of a finished package refused a review whose reviewer line held the word "spending", because it found "pending" inside it — surface: the notice about a reply that may not have arrived and the check in front of the tools that talk to other agents and the check of review papers before a change is published

These three small changes share no file and are tested together.

Sometimes a reply is sent and the confirmation gets lost. The server keeps a notice about it. It raised that notice again and again as if it were new, and a notice you had closed came back. Now it first looks whether the notice already says exactly this, and then leaves it alone.

Two agents are paired before they talk to each other, and the owner decides that. Sometimes an agent only wants to know whether the pairing is done. The check in front of the tools asked for an approval even then. Now a look is a look. Everything that changes a pairing still asks.

Before a change goes out, a small check looks whether somebody else has read it. If the line for the reader says "pending", the change is stopped. One reader had also looked at sentences about spending, and the check found "pending" inside "spending". Now it looks for the whole word.

To undo all three, revert the change.

## A notice about an undelivered reply is recorded once

**1. Harm removed.** The server said the same thing about the same old reply about thirty times a day for a week, and each time it wrote its whole notice list to the disk.

**2. Smallest change.** Before it writes, it looks whether the notice already says exactly this. If so, it leaves it.

**3. Left out.** No new time limit and no new setting. Old notices already end by themselves fourteen days after they were last raised.

## What happens today

Sometimes a reply is sent and the confirmation gets lost. The server cannot know whether it arrived, so it keeps a notice. It then goes through its list of such replies again and again, so that none is forgotten after a restart. That is right. But every time it also raised the notice again, as if it were new.

## Why that matters

The clean-up counts from the last time a notice was raised. So each one stayed for three weeks instead of two. Many old notices of this kind hide the few replies that really did not arrive. And a notice that somebody had closed came back at the next round.

## What already exists

The regular look, the notice, its closing when the confirmation arrives after all, and the clean-up.

## What is new

One comparison: same words, same state, nothing to do.

## What could go wrong

If a comparison missed a real change, the notice would show the old state. Both the words and the state are compared, and a test changes each of them once.

## What needs a decision

Nothing.

## Looking at the state of a pairing needs no approval

Two agents that want to talk to each other are paired first. That is a step the owner decides.

Sometimes an agent only wants to know: is the pairing done, or is something still open? Looking does not change anything. But the check in front of the tools did not know the difference. It saw the pairing tool and asked for an approval, as if a pairing was to be started.

So a harmless look could end in a question to the owner, or in a refusal. The agent then could not say what was still missing.

Now the check knows this one case. If the agent asks for the state, and for nothing else, it gets the answer at once. Everything that changes a pairing still needs the same approval as before. If the wish is unclear, for example because the action is missing or written differently, it is treated as a change, as before.

To undo the change, revert it.

## A reviewer line may hold the word spending

Before a change to instar goes out, a small check looks whether somebody else has read it. The review has a line for the name of that reader. If the line still says "pending", nobody has read it yet, and the check stops the change.

The check was too simple. It looked for the letters p-e-n-d-i-n-g anywhere in the line. One reader had also looked at the sentences about spending money, and the line said so. "Spending" ends in "pending", so the check believed that nobody had read the change.

Now it looks for the whole word. If somebody writes "pending", the change is stopped as before.

The one place where this went wrong was a review that had really taken place. The change had to be packed again, only because its reader had also looked at spending. Nothing else in the check is different: a line that is empty, or that only repeats the words of the form, is still refused.

To undo the change, revert it.
