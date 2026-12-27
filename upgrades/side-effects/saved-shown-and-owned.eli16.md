# Saving works after a deletion, projects and approval cards say what they are about, added wishes have an owner

**Change class:** correction — corrects: observed: a staged deletion caused every later save to fail; in December 2026 the running projects on the Work page said only that they move; a private card asked the owner to allow an action and said only “Use threadline: modify”; on 26 December 2026, a list of requests made by hand held half-done ones that hung on a finished one and had no owner; the record sorts such messages the same way — surface: automatic saving of the agent folder and an opened project on the Work page and the sentence of the private approval card and a message that extends a closed request is a request of its own

These four small changes share no file and are tested together.

A file that was already marked for deletion could prevent every later save of the agent folder. The save now handles that deletion and looks for files that are meant to stay on the machine. If a staged copy needs your attention, the log explains how to keep it safe before the next save.

A running project on the Work page used to say only "Moving". When you open it, it now also says what its conversation last worked on and when. The sentence is a note of your agent, not a proof that something is finished. Work older than three hours is not shown.

When your agent asks for your approval on a private card, the card now says in one plain sentence what you allow and for which agent. If the agent is not surely known, the card says so and does not guess a name. What your yes covers has not changed.

When you add a wish to something that is already finished, that wish used to be filed under the finished request, where nobody looked again. Now it becomes a request of its own and names the finished one.

To undo all four, revert the change.

## The agent folder can be saved again after a deletion

When you delete a file, Git can record the deletion before the next automatic save. The agent used to ask Git to add that missing file again. One deletion could then block every later save. The agent now keeps the recorded deletion and saves other work alongside it.

The agent also checks for files that belong only on this computer. The copy prepared for a save can be different from the one on disk. If removing that copy could lose work, the automatic save stops and the log explains how to keep it. There is one narrow exception. A staged snapshot of the live upload database can be dropped because the database also needs its journal. The working database stays on disk.

If the agent needs to renew a lease, it can still save just the eligible files it names. That save leaves unrelated staged copies intact. The earlier refresh can pull another commit and lose a version that existed only in staging. This change leaves that earlier step as it was.

To undo the change, revert it.

## An opened project says what it last worked on

An agent keeps a page with all projects of its owner. A project that is running said "Moving" there and nothing more, so the owner had to open the conversation and read it to learn what is being done. The agent already writes a short summary for itself each time a stretch of work ends. Now an opened project shows the newest one: "Last worked on (today 10:42)", followed by a sentence of at most two hundred characters.

The time is the time of the work, not the time when the summary was written, because a summary is sometimes written many hours later. A summary of work older than three hours is not shown, so an old sentence can never look like the present. Paused and finished projects show none.

The sentence is the agent's own note. It is not a promise, not a proof that something is finished, and not something the owner said. Only the owner sees it. When a conversation belongs to another person or to a shared place, its summary stays there and the row has no such line. When a summary cannot be read, the row looks as it did before.

To undo the change, revert it.

## The private approval card says what is allowed and for which agent

Before your agent does certain things for the first time, it asks you on a private card. For actions between agents, that card often said only “Use threadline: modify”. You could not tell what you were allowing, or for which agent.

Now the card says it in one sentence, for example “Tell Garden Helper that its message has arrived.” or “Set the trust level of Garden Helper (fingerprint 0123456789abcdef) to "trusted".” The fingerprint is a short piece of the agent's key. It helps you compare, but the short piece alone does not prove that an agent is the only one with it.

If the agent is not surely known, the card says “another agent” instead of guessing a name.

What your yes covers is unchanged: exactly this one action, as before.

To undo the change, revert it.

## A wish added to a finished request becomes its own

The agent keeps a record of what people ask it to do. Every message is sorted: is it a new request, a question about an old one, or something that adds to an old one? A message that adds something is put with the request it belongs to.

That is right while the request is still open. But sometimes a person adds a wish to something that is already finished: "And show the battery there too." Until now the wish was put with the finished request. That one stays finished, so nobody had the new wish on their list. It was written down and still lost.

Now the agent looks first whether the old request is closed. If it is done or was withdrawn, the new wish becomes a request of its own, with its own state, and it still names the old one. If the old request is open, nothing changes. A question such as "How did that go?" does not make a new request. And when somebody says that a finished thing is still not right, the old request is opened again, as before.

To undo the change, revert it.
