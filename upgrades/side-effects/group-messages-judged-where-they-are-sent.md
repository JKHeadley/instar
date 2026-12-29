- **Harm:** An agent writes a file, for example a note or a test, and the command is refused before it runs. The reason: the text in the file holds the name of a program that can send messages, and a word list judged the whole command as if it were a message. The agent had to write the same work again in another way. Nine of ten refusals in two weeks stood in the way of something that sent nothing to a person.
- **Smallest change:** The word list and the check that started it are taken out. The server already reads every finished message to a person and judges it by meaning. It takes over the two points it did not have. First, a claim of something seen or felt that this conversation does not show, and praise or giving in that nothing in the conversation carries. Second, a web address that the session was never given. The second one needs no model: the server looks into the record of the session.
- **Left out on purpose:** The guard for dangerous commands, the external operation gate and every other check before a command stay as they are. No other rule for messages changes. The two new points are hints: the message comes back once with the reason, and the agent decides. Both can be answered in two ways: change the message and send it again, or send it unchanged with one line that says why it is right. Neither can stop a message for good. A session whose record cannot be found or read gets no hint about addresses, and its message goes out as before. An address is only compared, never opened.
- Tone-check trial: 18 invented messages, each read once by two models with the exact wording of this change. Before it no rule asked for this, and of five invented bad messages none came back. With it all eight good ones pass, and eight of ten bad ones come back with each model; the two that pass claim a memory that the conversation neither shows nor denies, which the rule leaves alone on purpose. Evidence: the eighteen cases and both result files of 29 December 2026 are kept with the papers of this change.

# Side-Effects Review — Group: messages are judged where they are sent, not in the command

**Version / slug:** `group-messages-judged-where-they-are-sent`

**Change class:** correction — corrects: observed: in the second half of December 2026 a check that ran before every command refused commands that only wrote a file, because the text held the name of a send program — surface: the commands of an agent and the check of its messages on the server

## Summary of the change

grounding-before-messaging.sh, convergence-check.sh and check-spec-review-link.mjs are removed for new and existing agents. MessagingToneGate gets the rule B30_NOT_GROUNDED, and routes.ts gives the hint B31_UNSEEN_LINK from unseenLinks.ts before a message goes out or is passed on.

## Composition

The single member is upgrades/side-effects/messages-judged-where-they-are-sent.md, with its plain record upgrades/side-effects/messages-judged-where-they-are-sent.eli16.md and its release fragment upgrades/next/messages-judged-where-they-are-sent.md.

## Decision-point inventory

What does the old check still give that is lost? This is the whole list.

| Point of the old check | What covers it now |
|---|---|
| a limit is claimed | rules B16, B17 and B21, by meaning |
| a promise that may not hold | given up as a hint; promises are recorded and followed, whatever the wording |
| nothing found | B27, an absence wider than its evidence; a plain sentence without a wider conclusion is given up |
| an experience that did not happen | B30, where the conversation shows it |
| praise and giving in | B30, where the conversation shows it; words of apology by themselves are given up |
| an address nobody gave the session | B31, from the record of the session; before it was a list of known services |
| a page on the site of the engine | B31, with the way to a document |
| words of an outdated draft | given up |
| a design handed over without a readable page | B25, B26 and B24; a design only mentioned, with nothing asked, is given up |
| a session called finished too early | B15 and B18, where the message ends the work; a line in a log that nothing read is given up |
| the identity printed before a message | given up: it was printed where no session read it |
| WhatsApp and iMessage | B30 as every rule; B31 not, because these sends name no session |

## 1. Over-block

A hint can be wrong: an address known from general knowledge, or one that was given long ago in a very long session. The agent answers it once with a reason, and the same address is not asked about again in that message. Familiar services and the agent's own addresses are left out.

## 2. Under-block

What is given up stands in the list below. The word list was right in fewer than half of its cases in an audit of August.

## 3. Level-of-abstraction fit

Simplest sound route: The place where a message is sent. There the exact text is known, so nothing has to be guessed from a command.

## Framework generality

It holds for Claude Code and Codex alike. For both the server judges the finished message, and it reads both kinds of session record. Where the record of an engine does not keep the results of its web search, no hint about addresses is given.

## 4. Signal and authority

None is added. Both new points are hints that the agent can answer. The walls for a live credential and for ending one's own work stay in front of them. See docs/signal-vs-authority.md.

## 4b. Judgment-point check

No judgment is made. No model call is added.

## 5. Interactions

The hint about addresses stands behind the wall for credentials and before the check by meaning. After it is answered, the same message still goes through the whole check. The sentence about reading the thread first now opens the section about writing to other agents, for new and existing agents.

## 6. External surfaces

Two new reasons in the hand-back of a message to the agent. No page, no setting and no text for a person is new.

## 7. Multi-machine posture

The hint about addresses is given on the machine where the session runs, because its record lies there; also when the message is then passed on by another machine. An older machine sends as before.

## 8. Rollback cost

Reverting brings the check and its files back with the next update. Nothing has to be cleaned up.

## Conclusion

Writing a file is not sending a message. What is sent is judged once, where it is sent. To be looked at after the installation: the first ten hints of each of the two new rules, read by somebody who did not build them, right or wrong; and that no command that only writes a file is refused.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. Nothing is stored by this change. The hint names the address to the agent only; no text of a message goes into a log.

## Evidence pointers

tests/unit/unseenLinks.test.ts, tests/integration/telegram-reply-answered-before.test.ts, tests/e2e/answered-before-alive.test.ts, tests/unit/PostUpdateMigrator-pretooluse-parity.test.ts, tests/unit/PostUpdateMigrator-antiConfabulation.test.ts, tests/unit/instar-settings-hooks.test.ts, tests/unit/history-scope-advisory.test.ts, tests/integration/fresh-install.test.ts. To be looked at after the installation: the first ten hints of each of the two new rules, read by somebody who did not build them, right or wrong; and that no command that only writes a file is refused.

## Seen before

- **Searched:** the earlier designs for this check. Guessing from the command text what will be sent failed in three attempts in July, and the right place named there was the place of the sending.
- **Searched, leftovers:** the builder looked for the names of the three removed files in the whole tree. Left are the update step and the settings step that take them out, the list of old file names that the update knows, cases that show the check is gone, and two stored copies in the folder .instar of this repository that nothing starts. Documents and release notes keep the names as history.
- **The reader's search:** The non-author reader's own search for leftover mentions was stopped by the old check and was not made; the reading rests on the builder's search.
- **Reused:** the hand-back of a message with its reason, and the server's own way to find the record of a session.
- **Not used:** one more exception in the word list. It had been repaired at least eight times in December.

## Constitution check

The check was run on this record on 28 December 2026, against 113 standards. The run named six points; all are answered here.

- **Channel parity.** The hint about addresses needs the record of the session. A message to WhatsApp or iMessage names no session, so the hint cannot be given there; every rule of the check by meaning, with the new one about claims, holds for these messages too. The removed check never looked at the finished message on any channel.
- **Framework-agnostic.** Both kinds of session record are read. When an engine keeps no results of its web search, the record cannot say whether an address came from there. Then no hint is the honest answer; a hint would call right addresses wrong.
- **Judgment within floors.** Right: an invented page under a familiar service gets no hint. The list of familiar services is the one the removed check had, with a few names more. Many of these addresses are written from general knowledge and are right, and no look into the record can tell the two apart. It is a limit, not a safeguard, and stays named as one.
- **Observability.** Every hand-back of a message is counted by its rule in the server's log already, together with the answer of the agent. No text of a message is kept. So right and wrong hints can be counted at any time, not only once.
- **No deferrals.** The look after the installation needs real messages, which do not exist before it. It is a written task of the builder, with a second session as the reader. The part that can be shown before, a written file that is not refused, holds because the refusing program is gone.
- **Simplest robust route.** The simplest route is the one taken: the classifier is not made cleverer, it is removed. The script and its link helper were started by nothing else, so keeping them would leave dead files that look like a protection.

## Second-pass review

**Reviewer:** Constitutional Alignment and No Security Stalls, two sessions that did not write the change, read the whole source difference and its tests on 28 and 29 December 2026.
**Verdict:** CODE PASS on 29 December 2026 on head 3ea9bd3a35c722e70f52f8e916eef083149d47ad, which stands unchanged, line for line, on release 1.3.2991 as c911115c4ac975607687ed3ac0fd37b679d28ed0.

1. The removed check judged a command before anything was sent. The place that knows the finished text is the server, and it judges every message there already.
2. Every point of the old check stands in a list with what covers it now, or with the plain word that it is given up.
3. An address that nobody gave the session comes back as a hint, in code and without a model. A session whose record cannot be read gets no hint, and its message goes on.
4. A claim of an experience, praise without a reason and giving in without a new fact come back as a hint by meaning. The rule leaves a message alone when the conversation does not show it either way.
5. Existing agents lose the old files and their registration in the same update. For Codex a file that does nothing stays until its registration no longer names it, so no command is disturbed.
6. The head they read stood on release 1.3.2982. Both read the difference to the head they had passed before: one import line stands elsewhere, one hook is named in the page about files, one test case stands earlier, and one comment is as on main. The place of the new rule in the text was agreed again for this order.
7. One existing test keeps the list of all rules that may only advise. The new rule was missing there. Both read that one added name, the only difference to the head before.
8. Laid on release 1.3.2991 a program compared every added and removed line: all are the same. Release 1.3.2990 changed other parts of the message check; both joined without a clash, and the own tests ran again on the joined state.
