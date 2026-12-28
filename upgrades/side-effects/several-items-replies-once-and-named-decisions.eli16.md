# One message tells about several items, a reply arrives exactly once, and decisions name their talk

**Change class:** correction — corrects: observed: on 28 December 2026 a plain message about several moved items could not be recognized and most decisions in the record named no conversation, and between 28 November and 25 December 2026 22 Telegram messages that had never started were written off, 19 of them replies, and on 27 December 2026 a session whose connection broke sent the same reply twice in two of two trial rounds — surface: the delivery check for items that agents measure, Telegram replies, and the record of AI decisions

These four small changes are tested together.

When agents take over checking some of your items, one plain message about all of them is enough now. Before, each item needed its own message with exactly the stored words, or it stayed on your list. Every item in the message has its own link to take it back.

A Telegram reply that got stuck before its sending began was written off, although it had certainly not left. Now it goes back into the queue and is sent once. If a newer answer has reached you first, the old one goes back to the session that wrote it, which decides.

When the connection broke while a reply was being sent, the session could not learn whether it had arrived, and sometimes sent it twice. Now it can ask with the number it already has and gets a true answer.

Your agent keeps a record of its quick AI decisions so that they can be graded later. The record now names the conversation a decision was about, by its number only. So a session can be kept from grading its own work.

To undo all four, revert the change.

## One plain message can tell the owner about several items

Sometimes your agents can check a thing themselves, for example whether a test passes. Then that thing leaves your list. But first you get a message: we do this now, and here is a link if you want it back.

Think of a librarian who moves three of your books to another shelf. They leave you one note: "Your three books on gardening now stand upstairs, because there is more light. Here is a slip for each, if you want one back."

That is a good note. But the check in the library wanted something else: the full title of every book and the reason from the form, word for word, or the note did not count. So the friendly note was thrown out by the check, and the books stood on your list as if nobody had told you.

Now the check looks at the slips. Each slip belongs to exactly one book. If the slip is in the note, you were told about that book. If a slip is missing, torn or from last year, that book stays on your list.

The note must still be a real note. Three slips without a word do not count.

To undo the change, revert it.

## A message that never started is sent again

When the agent answers you on Telegram, the program first takes the message in hand, then notes "started", and only then sends it. Sometimes something hangs in between. After a minute a clean-up looks at messages that were taken in hand and never finished.

Until now the clean-up treated all of them alike: it wrote "may have arrived" and nobody touched them again. That is right when the sending had started, because the message could be on your phone and a second copy would be wrong.

But when the note "started" is missing, the message has certainly not left. Between 28 November and 25 December 2026 this happened 22 times, 19 times with a reply to a person. Those replies never came.

Now the clean-up looks at the note. Without it, the message goes back into the queue and is sent, once. With it, everything stays as it was. If a newer answer has reached you in the meantime, the old one is not sent after it: it goes back to the session that wrote it, which decides. The program that was hanging can no longer send the old copy, and a message whose time is over is not sent any more but recorded as not sent.

## A session can ask what became of its reply after a broken connection

When the agent answers you on Telegram, a small script hands the text to the agent's server, and the server sends it. The script waits for word that it arrived.

Sometimes the connection between the two breaks while the server is still sending. The message may be on your phone already, but the script does not know. It could only say: this may have arrived, please do not send it again blindly. The session then had no way to find out, because the server's own number for the message had never reached it. In two trial rounds it sent the same answer a second time, a minute or two later.

Now the script asks by itself when the connection breaks, and the session can ask again later. The script gives every reply a number of its own before it sends it, and the server's number for the message is made from that one. So the question works with the number that is already there. The answer is one of these: it arrived; it was certainly not sent and may be sent again; or it is still open, so wait and ask once more. If the server has no record, the answer says so and does not claim that the reply was not sent.

The question only reads. It sends nothing, shows no text, and a session can ask only about its own replies.

## The record of AI decisions names its conversation

Your agent makes many small decisions with the help of an AI: may this message go out like this? Is the job really finished? Later others look at a few of them and say whether they were right.

It is like at school: nobody should mark their own paper. For that, the paper has to say whose it is. On most of these papers that line was empty. The judges knew the conversation, they just did not write it down.

Now they do. Next to the decision stands the number of the conversation, nothing else: no text, no name. Whoever hands out the papers can see at once who took part and gives them to somebody else.

Nothing changes in the decisions themselves. The AI gets exactly the same question as before and never sees the number. And where a judge really does not know the conversation, the line stays empty instead of being guessed.

To undo the change, revert it.
