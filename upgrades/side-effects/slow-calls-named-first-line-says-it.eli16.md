# Alow database calls are named, and a message says first whether you are needed

**Change class:** correction — corrects: observed: 85 of 103 seconds of server freezes in one evening lay in no recorded call; on 25 December 2026 a status message to the owner said only at its very end that no action was needed — surface: the record of slow calls names database calls and who made them and docs/DESIGN-STANDARD.md, rule DS-WORDS-6

These two small changes share no file and are tested together.

When the server stands still for a moment, a small log says which call made it wait and who made that call. The log knew files and started programs, but not databases, although these answer in the same thread. Now it names database calls too. The query, the values and the name of the database are never written down.

The written rule for messages used to put what you need to do at the end. It now asks for it on the first line, together with what happened. This is a rule for those who write messages, not an automatic check, so an older habit can still show for a while.

To undo both, revert the change.

## The record of slow calls names database calls too

Imagine a small post office with one person at the counter. Now and then the line stops moving for a few seconds, and nobody knows why. So the person gets a notebook: "Every time I have to wait for something, I write down what it was and who asked for it."

At first the notebook had only two headings: "waited for a colleague" and "searched in the filing cabinet". One evening somebody added it all up. The line had stood still for 103 seconds, but the notebook explained only 18 of them. For the rest the page was empty.

Then someone noticed: the person at the counter also looks things up in many card boxes. While looking, they cannot serve anyone. But the notebook had no heading for it, so it was never written down.

This change adds the heading. From now on it also says "waited for a card box" and who had asked. What is on the card is never written down, only that it took a while. Writing it down takes far less than a millionth of a second.

It does not make the line faster yet. Perhaps it turns out that the card boxes are not to blame at all. But then we know that too, and look in the right place instead of guessing.

What changes for you: nothing you can see at first. When I stand still for a moment, I can find the reason sooner and remove it. If the change is wrong, we take it back in one step, or switch the notebook off.

## The first line of a message says whether you are needed

Instar has a written standard for everything a person sees. One of its rules is about messages. It said: tell the person what happened, then what it means, and then what they need to do.

That order sounds natural, but it has a flaw. The most important question of a busy person is: do I have to do something? With this order the answer comes last. On 25 December 2026 a long status message did exactly that. Only its very last line said that no action was needed.

The rule now asks for the answer on the first line that is visible, together with the outcome. "The installation went well. No action needed." is a good first line. Somebody who sees only that line in a notification knows enough.

Two things guard against misuse. "No action needed" must be true: if a question to the person follows further down, the line is wrong. And a longer message may still end with a section that gives every ask its link and says which answer settles it. The first line then already names the ask.

The rule is checked by a reader, not by a program. The reader covers everything but the first line and asks: is it clear what happened, and whether the person is needed?

To undo the change, revert it.
