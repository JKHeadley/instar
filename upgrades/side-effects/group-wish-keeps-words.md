- **Harm:** A request for one trip or one task was shown to every later session as a rule, and a reworded wish asked for more than the person had said.
- **Smallest change:** One question at the single place where a wish becomes lasting: is it lasting, and which of the person's own words say so? The words are checked against the message and stored as they are.
- **Left out on purpose:** The instruction that records corrections is not touched, older wishes are not cleaned up, and there is no new setting or job.

# Side-Effects Review — Group: a one-time request no longer becomes a lasting wish

**Version / slug:** `group-wish-keeps-words`

**Change class:** correction — corrects: observed: one-time requests were stored as lasting preferences, and stored wishes were wider than what the person had written or had lost their end — surface: the lasting wishes shown to every new session

## Summary of the change

Before a repeated wish is stored, a model answers whether it is lasting and quotes the words that say so. Code accepts the quote only if it stands in the named message of the owner, and widens it to whole sentences so that a "do not" or an "unless" is not cut off. A one-time request, or an answer that cannot be used, stores nothing and leaves the record open. The exact words are shown only to a reader who may see the owner's own sentences; everyone else reads the reworded wish, as today.

## Composition

The single member is upgrades/side-effects/wish-keeps-words.md, with its plain record upgrades/side-effects/wish-keeps-words.eli16.md and its release fragment upgrades/next/wish-keeps-words.md.

## Decision-point inventory

One question is added, in the weekly step that turns repeated corrections into wishes. A model decides; code checks only that the quoted words are the person's.

## 1. Over-block

A lasting wish that the question takes for a one-time one is not shown to new sessions. It stays recorded, the audit log says so, and the question is asked again when the wish comes up in a new message.

## 2. Under-block

A one-time request that the question takes for lasting is kept, as before. With no readable message of the owner, or on an agent with no model set up, the wish is stored as before.

## 3. Level-of-abstraction fit

Simplest sound route: one question at the one place where a wish becomes lasting. It runs in the server with whatever model is configured, for every framework the same.

## 4. Signal and authority

Stored wishes stay signals; they approve nothing. A wish whose quoted words relax a rule goes to a person. See docs/signal-vs-authority.md.

## 4b. Judgment-point check

One question is added, in the weekly step that turns repeated corrections into wishes. A model decides; code checks only that the quoted words are the person's.

## 5. Interactions

The review of repeated corrections sees every record, as before. A start that cannot prove whose session it is no longer shows the owner's own sentences on an agent with several people, and says so in one line.

## 6. External surfaces

The owner's messages go to the configured model with secrets removed, as in the recording step. Words from a conversation shared with other people are never used. The file viewer no longer serves the files that hold the exact words.

## 6b. Operator-surface quality

No page changes and nothing new to press.

## 7. Multi-machine posture

Machine-local by design: the question runs on the machine whose ledger holds the records. The stored wish replicates as before in its reworded form; the exact words stay on the machine that learned it.

## 8. Rollback cost

One step without a new version: disable the weekly job `correction-analyzer`. For good: revert the commit. One small table of judged message numbers then stays unread; nothing has to be repaired. LIVE: on with the installation, wherever learning from corrections is on.

## Conclusion

What every new session reads as the person's wish is lasting, and is what the person said. For seven days after the installation every newly lasting wish and every one held back is to be read; more than 2 wrong of the first 20 means the off step above.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No timer or job is added. The question is asked once per waiting wish in a weekly run that already exists, and a run starts no further question after two minutes.

## Evidence pointers

tests/unit/lastingWords.test.ts, tests/unit/CorrectionLoopDriver.test.ts, tests/integration/corrections-routes.test.ts, tests/integration/preferences-routes.test.ts, tests/e2e/correction-learning-lifecycle.test.ts, tests/e2e/session-hooks-full-run-injections.test.ts. Over three private sets of real messages about nine in ten one-time requests were held back; at most one in ten lasting wishes was. One limit set beforehand was missed by a single case in the smallest set; the largest set had been used by no trial and passed completely.

## Seen before

- **Searched:** our records, the pull requests and the code that records and stores wishes.
- **Found:** corrections already keep the exact words of a message; the stored wish did not. Four new wordings of the recording instruction were tried and each lost real corrections.
- **Changed:** one question between recording and storing, and the words that are stored.

## Constitution check

Run on 28 December 2026 against 113 standards; eight points. The code stays as it is, for these reasons.

- **Without a model the wish is stored by the old path.** Only where no model is set up at all, and there nothing is recorded that could become a wish. A model that fails or gives no usable answer stores nothing: the audit log says "lasting-unanswered" and the next weekly run asks again.
- **A wish without a readable message of the owner has no source.** That is so today, for older records. Such a wish shows no quote and no number, so nobody can take it for the person's words. New ones carry both.
- **The exact words do not go to other machines.** Whether a reader may see them is decided where they are read, and an older version on another machine would show them to everybody. The other machines keep the reworded wish they have today.
- **The reworded wish is still shown to people who may not see the exact words.** This is today's behaviour, and this change narrows it by nothing and widens it by nothing. The audience of learned wishes is a question of its own.
- **Words from a shared conversation are not used.** They may answer what another person said there. The wish is then stored as before, without a quote; it is not refused.
- **Two minutes for each run.** It is a floor for cost, not a judgment. What is left waits one week; the wish stays recorded meanwhile.
- **More than 2 wrong of the first 20.** The share comes from the trial, where about one in ten was wrong. It is a reason for a person of the team to take the off step; no code does it. Recording goes on.
- **A wish held back by mistake waits for a new message.** Every wish held back in the first seven days is read by a session, and the audit log keeps each one after that. The same messages asked again would get the same answer.

## Second-pass review

**Reviewer:** Identity and Security Levels, with Claude Builder Two

**Concur: PASS.** Read by two non-authors on 28 December 2026.

- Both read the code in several readings and asked for repairs: who may read the exact words, what a slow start shows, and that the words never reach another machine. All of them are built.
- The last reading checked that a wish that comes in from another machine is stored without exact words, and that an older copy is read without them.
- Neither ran a test or a type check; the rows decide that.
