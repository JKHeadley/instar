# The search for who said something finds messages that use a short form such as VM

You can ask your agent who said something, and when. The agent takes the words of your question, lets a small model suggest other wordings, and looks for messages with those words.

Until now it left out every word with fewer than four letters. That keeps small words like "the" and "was" out. It also threw away short forms such as VM, CI or PR. If you asked about virtual machines and the message only said VM, you never saw it, even though the model had suggested that very word.

Now a short form in capitals counts. It has to stand alone: the letters inside another word do not count. Short forms that are also ordinary words, such as IT or OK, are left out, because they would match nearly everything.

If the model finds no clear answer, you see up to six messages instead of three. The first three are chosen as before. The others are about the subject that most of the wordings share. You also see a sentence that says what helps: a name, a place or a date from the message.

To undo the change, revert it.
