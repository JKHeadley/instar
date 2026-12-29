# Side-Effects Review: a one-time request no longer becomes a lasting wish

**Version / slug:** `wish-keeps-words`

**Change class:** correction — corrects: observed: one-time requests were stored as lasting preferences, and stored wishes were wider than what the person had written or had lost their end — surface: the lasting wishes shown to every new session

1. **Harm:** a request for one trip or one task was shown to later sessions as a rule, and a reworded wish asked for more than the person had said.
2. **Smallest change:** one question at the single place where a wish becomes lasting, and the quoted words instead of the reworded ones. LIVE: on with the installation, wherever learning from corrections is on.
3. **Left out:** the instruction that records corrections is not touched (new wordings of it lost real corrections); no new setting or job; no clean-up of older wishes.

## Decision points

- Only an explicit "not lasting" or no usable answer holds a wish back. The records stay open in both cases and nothing recorded is lost.
- The quote counts only if it stands in the owner's message, white space aside. It is widened to the whole sentences it lies in, so a "do not" or an "unless" is not cut off. A quote that does not stand there, or is too long as whole sentences, is no usable answer. A second piece of the same message may name what a "this" means; it is checked the same way and left out when it fails.
- The exact words stand beside the reworded wish and are shown instead of it only to a reader who may already see the owner's own sentences: a running session that proves itself with its start token and is recorded here as the owner's or the system's, the owner's unlocked page, or an agent that surely has one person only. An audience that a caller only states never widens the answer, it can only narrow it. Everyone else reads the reworded wish, as today. The check is made at each reading, on both preference routes, and now also decides about the owner's own sentences at a start: a start without the token, for example a scheduled job, no longer shows them on an agent with several people, and one line says that they were left out. What is kept for a slow start holds the reworded wishes only, with the same line; an older copy is neither used nor kept. The exact words stay on the machine that learned the wish, so they are in no journal and on no other machine, and the file viewer no longer serves the files that hold them.
- A "not lasting" is kept for exactly these messages and not asked again until something new is said.
- Text the owner pasted into a message is kept out by the instruction only, not by code. Forwarded messages are kept out by code.
- With no readable message of the owner (older record, forwarded text, a conversation shared with others) or no model, the wish is stored as before.

## Side-effects questions

1. **Over-block:** a lasting wish that the question takes for a one-time one is not shown to new sessions. It stays recorded, the audit log says so, and the question is asked again when the wish comes up in a new message.
2. **Under-block:** a one-time request that the question takes for lasting is kept, as before.
3. **Level of abstraction:** the question lives in its own small module, the route supplies the messages, the driver decides what is stored.
4. **Signal vs authority:** stored wishes stay signals; they approve nothing. A wish whose quoted words relax a rule goes to a person, like one whose summary does. See docs/signal-vs-authority.md.
5. **Interactions:** gaps in the tool never pass this question. The review of repeated corrections sees every record, as before.
6. **External surfaces:** the messages go to the configured model with secrets removed, as in the recording step. Words from a conversation shared with other people are never used.
7. **Multi-machine posture:** machine-local by design: the question runs on the machine whose ledger holds the records. The stored wish replicates as before, in its reworded form. The exact words stay on the machine that learned it; the other machines show the reworded wish.
8. **Rollback cost:** one step without a new version: disable the weekly job `correction-analyzer`. Corrections are still recorded, and no new wish becomes lasting. For good: revert the commit. One small table with the numbers of judged messages stays unread; nothing has to be repaired.

## Framework generality

The question runs in the server with whatever model is configured for the balanced tier.

## Self-action

unbounded-self-action: no timer or job is added. The question is asked once per waiting wish in a weekly run that already exists. A run starts no further question after two minutes; the rest waits for the next run.

## Measured

- Over three sets of real messages about nine in ten one-time requests were held back; the largest set had been used by no trial and passed completely.
- One limit set beforehand was missed by a single case in the smallest set. Accepted, and said here, on the strength of the larger sets.
- For seven days after the installation every newly lasting wish and every one held back is read. More than 2 wrong of the first 20 means the off step above.

## Tests

- tests/unit/lastingWords.test.ts: only words of the named message are accepted; a message cannot leave its frame.
- tests/unit/CorrectionLoopDriver.test.ts: a one-time request and a missing answer are not stored and stay open; a lasting wish is stored word for word; words that relax a rule go to a person.
- tests/integration/preferences-routes.test.ts: the same stored wish on both routes for the owner, another person, and an open session with privacy unknown, off or for several people.
- tests/e2e/session-hooks-full-run-injections.test.ts: the start sends its token; a copy from before the update is not used, and no copy holds exact words. tests/unit/file-routes-never-served-jev-circles-excerpts.test.ts: the files are not served.
- tests/unit/PreferencesReplicatedStore.test.ts, tests/unit/PreferencesSync.test.ts: the exact words never go to another machine.
- tests/integration/corrections-routes.test.ts: through the real route, only the owner's own unshared messages are asked about.
- tests/e2e/correction-learning-lifecycle.test.ts: on a started server a repeated request is held back, and stored word for word once the question says it is lasting.

## 6b. Operator-surface quality

No page changes.

## 6c. Delight the user

What the person sees as their own wishes is what they said.
