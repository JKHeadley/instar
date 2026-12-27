# Names instead of ids and an answer that keeps its question

**Change class:** correction — corrects: observed: in December 2026 several dashboard pages showed internal ids and setting keys where a person expects a name; on 26 December 2026, many short answers from the last months could not be matched to the message they answered, because the log and the history had dropped its number — surface: labels on the pages of the dashboard and a reply in the message log, the history and the conversation search

These two small changes share no file and are tested together.

Several pages of the dashboard showed long internal ids or names of settings. Now they show the name, or plain words if no name is known. Where you need the exact id before a decision about a machine, one tap opens it.

When you answer one particular message in Telegram, the agent now writes down which one. So it can still tell weeks later what a short "yes" belonged to. The number is only for reading and never counts as a permission.

To undo both, revert the change.

## The pages speak in names, not in internal ids

When you open the dashboard, you want to read which computer is meant, which conversation, which safety check. In several places it showed something else: a long string of letters and numbers, or the name of a setting.

Those strings are useful to a program. A person cannot do anything with them.

The dashboard already had a small part that can tell a name from an id. Most pages used it, some did not. Now the remaining ones do as well. If a name is known, you see the name. If it is not, the page says so in words.

In a few places you may really need the exact id, for example before you decide about a machine whose key has changed. There you can open it with one tap.

Two small things went at the same time. A counter that nothing ever raised, so that it always showed zero, is gone. And a notice that came only once no longer says that it came once.

To undo the change, revert it.

## The number of the answered message is kept

In Telegram you can answer one particular message: you press it, choose "Reply" and write, for example, "yes". Everybody in the chat then sees which question the "yes" belongs to.

The agent saw that too, but only in the moment. In its written records it kept the word "yes" and the time, and dropped the link to the question. Weeks later nobody could say for certain what had been agreed to, above all when several questions had been open at once. When we looked through the last months of messages, many short answers could not be matched any more.

Now the agent writes down the number of the message that was answered, next to the answer. It stands in the message log, in the searchable history, in the search results and in the copy on the person's other computers. Plain messages have no such number. Telegram marks every plain message in a topic as an answer to the message that opened the topic; that is not a real answer, so it is left out.

Old messages stay as they are. We do not know what they answered, and the agent does not guess. The number helps with reading only: it never counts as a permission, and everything that asks for a proper yes still asks for it.

To undo the change, revert it. The extra column may stay; nothing reads it then.
