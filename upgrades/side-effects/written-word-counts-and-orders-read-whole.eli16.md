# A clear written word decides a project, a list of orders is read to its end, and a message check can be repeated

**Change class:** capability — ladder: entry: toneGate.replayInput

These three small changes share no file and are tested together.

The computers of one agent ask each other for their orders. The asking one took the first 2,000 and did not say that more were left out. Now it turns the pages to the end, and says so when it could not.

The owner of an agent can decide what happens to a project. Until now only a tap on a button counted, so somebody who had already written that a project should pause was asked again. Now a clear sentence counts: the agent does it, says so in one line, and names the word that undoes it. If the sentence is not clear, the button comes as before.

Before an agent sends a message, a second model checks it. On development agents the computer now keeps what that model saw, so that a wrong decision can be looked at again. Credentials are taken out first, the copy stays on the computer and goes after about 14 days, also when the message itself was deleted earlier. It can include words other people wrote in the conversation. All other agents keep nothing new.

To undo all three, revert the change.

## A computer reads the orders of another one to the end

Change class: correction — corrects: observed: on 2026-12-25 one machine held more than 2,000 orders and every other machine took only the first 2,000 of them without saying so — surface: how a machine reads the list of orders of another machine

Imagine two offices that share the same work. Each keeps a list of who promised what and until when. If one office closes, the other one must know its list, or promises are forgotten.

So the offices ask each other for the list. The answer was one long roll of paper. The office that asked read the first 2,000 lines and put the roll away. It did not write down that there was more. As long as the lists were short, nobody could notice. Now one list has more than 2,000 lines, and it grows every day.

From now on the list comes in pages. The asking office reads a page and then asks: what comes after this line? It goes on until the other office says that this was the last page. So nothing is left out, however long the list becomes.

Every line has a fixed number, and the pages are sorted by it. If a new line is added while somebody is reading, no other line is skipped or read twice.

If something goes wrong in the middle, the asking office writes down that it did not get the whole list. Then nobody believes that everything was read.

An office with an older program does not know pages. It sends everything at once, and now all of that is read too.

## The clear written word of the owner decides a project

Your agent can look after a list of projects and check on them. When you want one of them to rest, you say so. Until now that was not enough. The agent sent you a button, and only pressing it counted. If you missed the button, the project stayed on the list and you were asked again. By 25 December 2026 this had happened more than once.

Now your clear word is enough. If you write “please pause this project” in the project's own conversation, it is paused. If you write “agreed” next to a line in a document that says “Garden: close”, that project is closed. You get one short line that says what was done, quotes what you wrote, and tells you the word that undoes it.

Your agent reads your message in its context, and only when it means this does it act. A second check then makes sure that nothing is left open: it has a short list of words it knows. If you write something else, a question for example, you get the button as before. It also looks at what you wrote afterwards. If your very next message is anything but a yes or a thank you, or if you said “go on” or “wait” later, it asks. If it cannot read your later messages, it asks too.

Closing a project deletes nothing. The conversation stays, and the program does not claim that the work was finished. One word opens it again.

Each message counts once. If you undo a decision, the old message cannot bring it back.

To undo the change, revert it.

## A check of an outgoing message can be repeated on the same computer

Before your agent sends you a message, a second model reads it and decides whether it may go out. It does not see only the message. It also sees the last few messages, a quoted reply, requests that are waiting and some other notes.

Until now the log of these decisions kept a fingerprint of the message and little else. If a decision was wrong, nobody could put the same question again. On 25 December 2026 this happened with a message that lacked a link it needed.

Now a development agent keeps the parts of the question exactly as the check saw them. It keeps only what was shown, not the full conversation behind it. That can include words written by other people in the same conversation. Before anything is stored, the parts are searched for credentials, and what is found is taken out. If that search fails, or if the copy is too large, no copy is kept. The decision still counts, and the log says that a copy is missing.

A small program can then rebuild the question and compare its fingerprint with the saved one. It says honestly whether the copy is exact, changed by the cleaning, or incomplete. It asks no model anything.

The copy stays on this computer. Reports and other computers do not get it, and it is left out of backups. If a decision log was ever part of the history that a Git backup would send, the backup now stops, even if the file was removed later. The copies go away with the normal clean-up, after about 14 days. This means a copy can stay for some days after the message itself was deleted.

Agents that are not development agents never keep these copies, even if somebody switches it on. On a development agent it can be switched off.

To undo the change, revert it.
