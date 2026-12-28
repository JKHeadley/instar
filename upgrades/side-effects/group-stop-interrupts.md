- **Harm:** a message that is not an exact stop command is judged by a model, which sees that one message without the conversation around it. If it took the message for a stop, the session was ended and the message was not handed over. An instruction such as "please stop painting, write a list first" was answered with "Session terminated". In the case that was seen the first judge was undecided, a second model settled it with yes, and that alone was enough.
- **Smallest change:** only an exact stop command still ends a session. A stop that a model suspects interrupts the running step and the session gets the whole message. The gentle way exists since 26 December for a stop that no model could judge; it is now used for every suspected stop. No setting, no other question to the model, no other limit.
- **Left out on purpose:** on Telegram, a message for a session that runs on another machine arrives with the sentence in front, but that session is not interrupted; it reads the message at its next step. Until now such a message found no session here and was lost. The stamped design of the emergency stop still says that a judged stop may end a session; its amendment, and the interruption on another machine, are tracked as changes of their own, with an owner and a date.

# Side-Effects Review — Group: a stop that a model only suspects interrupts the session and no longer ends it

**Version / slug:** `group-stop-interrupts`

**Change class:** correction — corrects: observed: on 2026-12-28 an owner wrote a longer instruction with a stop word in it, and the emergency stop ended the session instead of handing the instruction over — surface: the owner who writes an instruction with a stop word in it gets it carried out by the same session

## Composition

The single member is upgrades/side-effects/stop-interrupts.md, with its plain record upgrades/side-effects/stop-interrupts.eli16.md and its release fragment upgrades/next/stop-interrupts.md.

## Summary of the change

Only an exact stop command ends a session now. A stop that a model reads in a longer message interrupts the running step, and the session gets the message whole. This holds for Telegram, Slack and the app. Tier 1.

## Decision-point inventory

`may this message end a session` — invariant; basis: enumerable-domain; evidence: the exact stop commands are a fixed list, and ending a session loses its running work.
`may this message interrupt a session` — judgment-candidate; the floor is that nothing ends and the message is always delivered; the arbiter is the existing stop judge, and the session after it.

## What happens in both cases

Before: "Two walls of the shed are still wet. Please stop painting. Write a list first" ended the session. After: its running step is interrupted, and it gets these words with the sentence "This may be a stop. Read it first; if it is one, stop. If it is not, answer it and go on with your work." The message "stop" still ends the session at once.

## 1. Over-block

None. Nothing that was delivered before is held now.

## 2. Under-block

A real stop in free words no longer ends the session by itself. Its running step is interrupted at once, and the session reads the message first and decides. Whoever wants the end for certain writes "stop" or "/stop".

## 3. Level-of-abstraction fit

The check for stops keeps deciding what a message is. It only says "interrupt" where it said "end" on the word of a model. The session, which knows the conversation, decides what was meant.

## 4. Signal and authority

No new authority. See docs/signal-vs-authority.md.

## 4b. Judgment-point check

No judgment is moved, and no model call is added.

## 5. Interactions

An exact stop, a plain pause of a project, the memory for a repeated delivery and the receipt of a stop are unchanged. A pause that a model suspects was already delivered as a message. A second delivery of the same message is still recognised and not acted on twice. An app message that is served on another machine is judged there, as before; the new word stays inside one process, is not stored and never travels. While machines run different versions, one with an older version can still end a session on its own guess, or send a guessed stop on; both end when every machine has this version, so the installation must reach all of them.

## 6. External surfaces

An owner no longer reads "Session terminated" after an instruction. In Slack and in the app the session gets the message without the sentence in front.

## 6b. Operator-surface quality

No operator surface.

## 6c. Delight the user

- Screenshots: no visible change — no screen changes; the owner reads the answer of the session in place of a notice that it ended

## 7. Multi-machine posture

Machine-local by design: machine-local-justification: hardware-bound-resource. A key press reaches only a session on the same machine. Messages for another machine travel as before.

## 8. Rollback cost

Revert the commit. No migration or state repair.

## Constitution check

One run of the constitution check on 2026-12-28, on the whole text without the numbers of the test runs: 3 findings, none changed the code.

- Structure Decides Alone Only on an Exact Match, a clear stop in free words now depends on the session: this is the purpose of the change and the owner's own decision. The running step is broken off at once by the server, without the session's help; only what comes after it is left to the session, which knows the conversation. A person who wants the end for certain writes "stop".
- Cross-Machine Coherence Under Degraded Conditions, a session on another machine is not interrupted: right, and named above. It is no step back, because until now such a message was not delivered at all. The interruption there is tracked as a change of its own.
- No Deferrals, the design document is amended separately: a stamped design is never changed inside a code change here. The amendment is tracked with an owner and a date.

## Conclusion

A guess can cost a session at most one interrupted step, and no words of the owner are lost.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. The change starts and repeats nothing new. No registered class names this fault.

## Evidence pointers

tests/unit/MessageSentinel-one-verdict-per-message.test.ts, tests/integration/telegram-forward-sentinel-intercept.test.ts, tests/integration/team-access-guards.test.ts, tests/integration/mobile-slack-from-app.test.ts, tests/e2e/telegram-maybe-stop.test.ts and tests/e2e/slack-stop-one-conversation.test.ts.

## Seen before

- **Searched:** every caller of the stop check, the gentle way for an unjudged stop, the design document, and the open pull requests.
- **Found:** the gentle way already interrupts and delivers when no model could answer.
- **Differs:** the same way is now used when a model did answer and only suspects a stop.

## Second-pass review

**Reviewer:** the non-author reviewer, who did not write the change

PASS for the code, by reading, no run of its own (2026-12-28). Checked: only the fixed list of exact stop commands, and the plain pause of a project, can still end a session; on every way in the new answer only interrupts and delivers; the new word never travels between machines. Asked for: the papers say what an older version still does, and that the installation must reach every machine; both are said under Interactions. Seen, without a condition: Telegram asks first whether the session is working before it interrupts, while Slack and the app always send the key, as a pause did until now.
