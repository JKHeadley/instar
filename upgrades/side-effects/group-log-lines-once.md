Two messages, repeated without end, took about 70 percent of one server's error log on 24 December, so the log reached back only 22 hours.
Each of the two is now written once per cause: one not again within 15 minutes, the other only when its text changes.
Left out: a general limit for all log lines, a larger log file, and any change to what the two messages report about.

# Two repeated log messages are written once per cause

**Change class:** correction — corrects: observed: on 24 December two repeated messages took about 70 percent of one server's error log, which therefore reached back only 22 hours — surface: server error log, shared conversations and identity recovery

## Summary of the change

Tier 1. `noteOpenStep` in `src/server/ConversationGraphDefault.ts` now remembers the last reason written for each step, and asks the report throttle that the file already has before it writes. `reconcileIdentityActivation` in `src/commands/server.ts` remembers the text it wrote last and writes a held activation only when the text differs.

## Decision-point inventory

None is added or changed. Both places only decide whether a line is written.

## 1. Over-block

Nothing is blocked. A reason that returns within 15 minutes is written when they are over, if it still stands.

## 1b. Simplest robust route

Removing the messages would hide a real cause: one of them led to the repair in #5033. A larger file would only move the limit. The throttle is already in the file, so one more use of it and one remembered text are enough.

## 2. Under-block

Not applicable.

## 3. Level-of-abstraction fit

The rule stands where the lines are written.

## 4. Signal vs authority compliance

Under docs/signal-vs-authority.md both lines are signals. No authority changes.

## 4b. Judgment-point check

No judgment by a model is added.

## 5. Interactions

The remembered reason of a step, which a test helper reads, is now the last one written. The helper starts a fresh process, where every reason is written the first time. The throttle holds at most 256 keys and forgets the oldest, so an early repeat is possible and harmless.

## 6. External surfaces

None. The messages keep their text.

## 6b. Operator-surface quality

Unchanged.

## 6c. Delight the user

Unchanged.

## 7. Multi-machine posture

Each machine writes its own log. No message between machines changes.

## 8. Rollback cost

A revert. Nothing is stored.

## Self-action

None.

## Related work

#5008 and #5059 limit other reports of the same file.

## Seen before

Yes: #5008 repaired a report of the same file that repeated its cause. It did not cover reasons that take turns.

## Class-Closure Declaration

unbounded-self-action: n/a, no loop, timer or retry is added; a repeated write becomes rarer.

## Tests

Two unit cases call the real method: fifty calls with two reasons in turn write two lines, a new reason and another machine are written at once, and a reason that came back and stays is written once the quiet window is over. One case checks the wiring in the server's start file. No integration or e2e test is added: no route, setting or stored data changes.

## Second-pass review

**Reviewer:** Echo's session for throughput, not the author. It found one fault in the first draft: a reason that returned inside the 15 minutes and stayed was remembered but never written, so the log went on naming the reason before it. Only a written reason is remembered now, and a case holds it. It found no reader of the two lines and passed the start file as it is.

## Constitution check

One run at 06:33 Pacific on 24 December on the side-effects record, 111 standards, four advisory findings, no change to the code made.

- **"Judgment Within Floors", the 15 minutes:** the window is the one this file already uses for its other reports since #5008. A reason that returns and is gone again inside it is not written a second time; its first line stands in the log.
- **"Judgment Within Floors", 256 keys:** the bound of the same existing throttle. This change has about a dozen reasons for each machine, and past the bound a reason is only written too early.
- **"Verify the State, Not Its Symbol", the same text after a recovery:** the remembered text is cleared when activation is allowed, so a later hold is written again. The text holds only machine names and fixed codes, so the same text is the same cause.
- **"Bug-Fix Evidence Bar":** the first case repeats the observed alternation through the real method: 100 lines before, 2 after. The second message has a wiring case only. Both are counted in a real server's log after the install.
