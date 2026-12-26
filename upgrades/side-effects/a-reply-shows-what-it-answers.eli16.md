# A reply shows which message it answers, and the log names the machine a document waits for

**Change class:** correction — corrects: observed: a person replied to an earlier message, but the agent received only the new words and could not tell which message they answered; when a document audience could not be confirmed, the local log gave no machine or waiting time — surface: replies to earlier messages of the agent in Telegram and the local server log while a document cannot be shown

These two small changes share no file and are tested together.

When you reply to an earlier Telegram message from your agent, it can now see a short quote above your answer. This helps it tell which question you meant. It never quotes another person. You may still need to give context if the forwarding service is older or your reply had to wait in a queue.

When a document cannot be shown because the service cannot confirm who may read it, the local log can now explain what is happening. It names the unanswered machine and when this wait began, with one line for the wait instead of one for every question. When the machine answers again, the log says that the wait ended. Nothing about access changes.

To undo both, revert the change.

## A reply shows the agent which message it answers

Suppose your agent asks whether to move a meeting and then asks whether to send a reminder. You use the Reply button on the first question and type "yes". The link to that question is what makes your answer clear.

On 3 December a reply reached an agent without the words of the earlier message. The service that forwards Telegram messages had passed along the number of the message being answered. The agent reading the conversation saw only the new text.

For a reply that goes through immediately, the forwarding service now checks who sent the earlier message. If it came from the same bot, the service can include a short quote from the text or caption. The agent sees up to 300 characters above your reply. Another person's message and messages from other bots are never quoted. The quote helps the agent understand the conversation and gives it no extra permission to act.

An older forwarding service still sends no quote. If your reply has to wait in the forwarding queue, it still arrives without either the earlier message number or the quote.

To undo the change, revert it.

## The log names the machine a document waits for

A document can be shown only after the service has confirmed who may read it. On 25 December, for about two hours in the afternoon, two documents could not be read or changed because that answer was unknown. The problem went away by itself. The local log showed that the audience was uncertain, but it did not say which other machine had stopped answering or when that waiting period had begun. Looking back later could not recover that explanation.

The service now keeps a small memory of the unanswered peer intervals that it already uses when deciding whether it can serve team phones. When an unknown document audience is caused by an awake peer that has not answered, the local log records that machine and the ISO time at which the interval began. Asking about many documents during the same interval produces one line. If the peer answers, or the waiting evidence is otherwise replaced by a new interval, the log records that the old interval ended. A brief moment in which the peer falls outside the current five-minute evidence window keeps the same interval when it returns with the same start time. When the wait ends because the machine answers or goes to sleep, the log closes that interval.

The audience decision itself is unchanged. An unknown answer without a machine line means another cause, such as the first exchange after start or wake still being unfinished, a damaged or gapped access log, or the strict 24-hour setting. The log never names a machine merely because one of those causes applies or a read failed. A failure to write the line also cannot change the answer returned to the document request. The memory is bounded to one open interval for each current peer.

To undo the change, revert it.
