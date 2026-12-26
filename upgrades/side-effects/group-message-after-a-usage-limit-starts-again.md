- **Harm:** when a session had ended at the usage limit of its account, the next message to that conversation started nothing. The person got a red notice with an internal detail of the check and was told to switch the account by command, add an account, or write again. Another connected account with room was not tried. Shown on the unchanged code by a test on 26 December 2026.
- **Smallest change:** the message starts the conversation again, like a message to any other ended session, when the start goes to another connected account than the one that just ended. When every account reads full, nothing starts and the answer says so. When nothing is known, the person is told once that the limit may still hold, and the next message starts the conversation.
- **Left out on purpose:** every other start, the order in which accounts are chosen, account pins and exclusions, the Always available sign-in, sessions that a person stopped on purpose, and the notices about sessions that are still alive.

# Side-Effects Review — Group: a message after a usage limit starts the conversation again

**Version / slug:** `group-message-after-a-usage-limit-starts-again`

**Change class:** correction — corrects: observed: on 26 December 2026 a test on the unchanged code showed that a message to a conversation whose session had ended at its usage limit started nothing, although another connected account had room, and answered with an internal detail and three account commands — surface: the Telegram answer to a message whose session has ended

## Summary of the change

server.ts lets a message to a session that ended at its limit take the ordinary restart, with the ended account passed along as the last choice, and answers instead when every account reads full, or once when the start would not reach another account. UsageWallRescue.ts answers whether all are full and puts the ended account last in both choosers. SessionManager.ts and the two placement types carry it through. userNotices.ts holds the new text.

## Composition

The single member is upgrades/side-effects/message-after-a-usage-limit-starts-again.md, with its plain record upgrades/side-effects/message-after-a-usage-limit-starts-again.eli16.md and its release fragment upgrades/next/message-after-a-usage-limit-starts-again.md.

## Decision-point inventory

One. Whether nothing is started is decided by the stored readings and by the account a start would get. The words on the screen of the ended session only open this question. If they are wrong, a person with one login has to write once more.

## 1. Over-block

When every connected account of that kind reads full, and once when nothing is known, for example with one login. The message then has to be sent again; both answers say so.

## 2. Under-block

Another account that is in truth full can still be started on when its reading is missing. That session ends at the limit, and the next message is answered by what is then known. There is no loop: every start needs a message from the person or, before they were told anything, one repeat that lands on another account.

## 3. Level-of-abstraction fit

Simplest sound route: the handler that already restarts ended sessions, and the one place that knows the readings of the accounts.

## Framework generality

Claude Code and Codex conversations both start again on another account of their own kind; there is a case for each, and for the history that goes along. A conversation on another framework takes the ordinary restart, because no accounts are listed for it.

## 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

## 4b. Judgment-point check

No judgment is made. No model call is added.

## 5. Interactions

The usual protections of a restart apply: two quick messages start one session, and the limits on the number of sessions stay. Local Codex models do not run on a listed account, so they start as usual. For the Always available sign-in nothing is known, so the one line comes first. Moving a live session at its limit is not touched.

## 6. External surfaces

The answer in Telegram when a message reaches a conversation whose session ended at its usage limit. The old notice is gone, the usual line about a restarting session takes its place, and there are two new texts: one when every account is full, one when nothing is known. No route, setting or stored format changes.

## 7. Multi-machine posture

The message is handled on the machine that serves the conversation, with the accounts this machine can use. Nothing new is stored or shared between machines.

## 8. Rollback cost

Revert the commit. Nothing is stored in a new form.

## Conclusion

A conversation that ended at a usage limit comes back with the next message, and if it cannot, the answer says why. The old notice was counted in the message history of one agent, by its fixed first words and without reading other texts: none since May 2026, while other notices of the server are there.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No timer, retry or loop is added. One message makes at most one start.

## Evidence pointers

tests/unit/quota-death-restart.test.ts, tests/unit/usage-wall-rescue.test.ts, tests/unit/codex-spawn-wall-placement.test.ts, tests/unit/interactive-session-pin.test.ts, tests/unit/always-available-token.test.ts, tests/integration/resume-follows-account-spawn.test.ts, tests/integration/codex-spawn-wall-placement.test.ts, tests/unit/resume-follows-account-dead-pane.test.ts. The old notice was counted in the message history of one agent, by its fixed first words and without reading other texts: none since May 2026, while other notices of the server are there.

## Seen before

- **Searched:** the path from an arriving message to a new session, both choosers of an account, every test that names them, the store for messages waiting for a session, open pull requests and the history of the files.
- **Found:** the ordinary restart stood right beside this case and was only blocked for it. A fresh start already picks an account with room by itself. It could still pick the ended one again, because its last stored reading may be older than its end.
- **Not a repeat:** moving a session that is still alive at its limit exists already and stays as it is. This change is about a session that has already ended.
- **Honest limit:** in the message history of the agent this was built with, the old notice does not occur since May 2026. The fault is read from the code and shown by the test, not counted in use. Other agents were not checked.

## Constitution check

One completed run, 113 standards, four possible points, all answered. One repair came after it: where nothing is known about the accounts, the person is told once that the limit may still hold, and the next message starts the conversation. It adds no new decision by a model and no loop.

- **Can a wrong reading hold a message back?** Only if every connected account reads full at the same time, by a reading that is fresh or whose reset still lies ahead. Another connected account without a full reading is enough for a start. Where nothing is known, one message is answered by a plain line and the next one starts the conversation. Before this change every such message was held back, also when another account was free. The sender is told at once and never left in silence.
- **Why no automatic second attempt?** A start that ends at the limit again shows it only some time later, when the session is already running. A second start by itself would then be a new loop that starts sessions, and it could answer the same message twice. The next message tries again, and by then the readings are newer.
- **Why does the person have to send the message again?** Because nothing in this path keeps a message for hours or days, and the text must not promise what the code does not do. Before, the person had to understand accounts or write twice in every case; now only when no account has room. Keeping such a message until an account is free again is a larger piece with its own risk of a double answer, and it is no part of this change.
- **Is there proof through the real channel?** Not yet for a real used-up account, and no account is used up for a test. The cases run the shipped message handler from the arriving message to the start, with invented sessions. The type check covers one line of wiring in the server start. A look at a real case belongs after the installation.

## Second-pass review

**Reviewer:** Ladder Operations, a session that did not write the change, read the code on 26 December 2026. Token Pacing read the rule for choosing an account, and One Decision Card read the texts, both on the same day and neither of them the author.

**Verdict:** PASS on the code, PASS on the account rule, PASS on the texts

1. The account that has just ended is a last choice and not a ban. With no other account it is judged by its own reading, and it is not marked full for anyone else.
2. When every account reads full by a reading that can still be true, nothing starts. A missing or outdated reading never counts as full.
3. Token Pacing found one gap: a Claude start can also land on the machine's own login, and that login need not be in the list. Such a login does not count as full, with a case for it, unless starts are pinned to the connected accounts.
4. A second reader found that with one login, or with nothing known, a start could land on the used-up login again and promise an answer that never comes. Now the person is told once that the limit may still hold, and the next message starts the conversation. Two quick messages start one session.
5. The same reader then found that the server gives an unanswered message in again after five minutes, and that this counted as the next message. Now such a repeat starts nothing once the person was told, and does not tell them twice. The fresh start after a failed resume now avoids the ended account as well.
6. One Decision Card asked for a time with its zone and for a sentence that says plainly that nothing comes back to the message by itself. Both were taken over word for word, and no code answers such a message later behind the reader's back in the ordinary setup.
7. Known limits, accepted by the reader: the wiring of the new question inside the server start is covered by the type check and not by a case of its own, and a used-up window of a single model family alone does not count as a full account.
