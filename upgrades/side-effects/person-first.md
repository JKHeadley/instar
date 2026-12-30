# A message is read by a Codex session while it works, a person's first, and none is left unsent: side effects

**Change class:** correction — corrects: observed: on 2026-12-28 letters to working Codex sessions waited up to forty minutes for the end of the answer before them, a message of a person would have stood behind them, and twice a typed text stood unsent in the input line for minutes — surface: the person who writes to a Codex session at work is read at once, and what is typed is also sent

Tier 1. Runtime files: src/core/SessionManager.ts, src/core/preparedDeliveryOrder.ts and src/core/StuckInputSentinel.ts. Test file: tests/unit/codex-person-before-letters.test.ts.

- **Harm removed.** A message to a Codex session that is working was typed only after the end of its present answer, one for each answer, in the order of arrival. The waits added up, and a person who wrote there would have stood behind every letter, also with a sentence that stops the work. Besides, a text whose Return got lost stayed in the input line until the next one was typed on top of it.
- **Smallest change.** Codex reads a new message while it works. So the next text is typed as soon as the session has read the one before and its input line is visibly empty; a person's message goes before every letter. If our own whole text, and nothing else, still stands there unread, Return is pressed once more.
- **Left out on purpose.** The order among letters, and the order among messages of people, stay as they are. The records of the deliveries and their reader are unchanged. Sessions on Claude, and what is done with their menus, are not touched.
- **In both cases.** A Codex session works on a long answer and two letters wait. A person writes: the message is typed at once, the letters follow, each as soon as the one before was read. The text before is not read yet: the message of the person comes next. A typed letter still stands in the line: Return is pressed once more; if it stands there after that, it is reported and nothing is typed on top of it. A question of Codex is open: nothing is typed and no key is pressed.
- **Over-block.** A conversation takes seven waiting letters instead of ten; the eighth is refused as the eleventh was, and its sender tries again and is told. Where the input line cannot be recognised, messages wait for the end of the answer as before.
- **Under-block.** More than three messages of people that wait at the same time as seven letters can still find no place, and so can a person when a hundred messages wait on the whole machine. A text that somebody else wrote around is not sent for them; it is reported. Messages that an open menu held back go in in the order they arrived, so a person can stand there behind letters, two seconds for each. A row of a running session that cannot be read still stops the round when its turn comes, as before. If the text before was not read yet when the server restarts, the next one waits until it is read.
- **Layer and authority.** The order of typing already belongs to the session manager, and pressing Return again to the watcher for unsent text. The store of the deliveries and the reader of the transcript are not touched. It gets no new power. See docs/signal-vs-authority.md.
- **Interactions.** A message that may be a stop interrupts the work first and is then typed; until now a waiting letter would have been typed before it. A plain stop ends the session before any queue. A text is never typed into a question of Codex, beside words somebody is writing, or on top of an unsent text. While messages wait, an older version cannot take over, because the code that types them differs; that check exists and is unchanged.
- **Multi-machine posture.** Machine-local by design: machine-local-justification: hardware-bound-resource. The input line and its queue belong to the terminal of the session on its machine; a conversation that moves takes its waiting messages along as before.
- **External surfaces.** None. No other service, no new text to anyone.
- **Rollback.** Revert the commit. No migration or state repair.

## Constitution check

One run of the constitution check on 2026-12-28, on the whole text without the numbers of the test runs: 7 findings. None changed the code; one corrected the explanation.

- Judgment Within Floors, three places kept for people: the store takes ten unfinished messages for each conversation, and that limit is older than this change. An eighth letter is not lost: its sender is told and tries again. A place that is taken only when a person needs it would have to put out a letter that was already accepted.
- Judgment Within Floors, one more Return: right, two lost keys in a row are possible. The second Return is pressed only after a new look at the line, and the loss is then reported. More presses without anybody looking could answer a question that opened in between.
- Verify the State, two seconds: the record of the session says whether a text was read, and that is the ordinary proof. The two seconds count only for a person's message that joins a letter Codex keeps in its own queue. If the screen is slower than that, both texts still arrive, one directly after the other.
- The Operator Channel Is Sacred: named above. A person finds more room than before, not less, and is told when there is none. A plain stop does not use this queue.
- Accepted Intake Must Drain: a person would have to write without a pause for letters to wait forever. Letters are told to their senders as failed after their time, as before.
- Framework-Agnostic: the session manager already holds the queue for Codex sessions. The reading of its input line stands in one helper file.
- A document may not assert what it cannot keep: right. The explanation said that a person's message always goes first. It now names the exception: messages that an open menu held back go in in the order they arrived.

## Seen before

- **Searched:** the queue of typed messages, its order, its limit, the reader of the transcript, the watcher for unsent text, the marks of every channel and the open pull requests.
- **Found:** the order lives in one helper and one loop; the store already answers which texts were read; the watcher already presses Return and reports.
- **Differs:** no second queue, no new record and no second watcher; the existing loop sorts people first, and the watcher learns to read the input line of the present Codex.
