- **Harm:** when the search copy of a Slack message cannot be written, the message itself is dropped before the agent sees it, and a reply that Slack already has is reported as a server error, so it could be sent again. Shown by tests on today's main; not counted on a live server.
- **Smallest change:** the failed copy is caught at the four places in two files, and the message goes on. No new setting, and none removes this harm.
- **Left out on purpose:** the same guard for iMessage, where nothing listens today, and a second try for the search copy.

# Side-Effects Review — Group: a failed search copy no longer drops the Slack message

**Version / slug:** `group-slack-message-survives-copy`

**Change class:** correction — corrects: observed: in tests on main of 2026-12-23 a failed write of the search copy drops the Slack message in front of it — surface: a Slack message still gets its answer when that write fails

## Summary of the change

A Slack message goes on to the agent when its search copy cannot be written. Tier 1, two runtime files, one small method and one catch.

## Composition

The single member is upgrades/side-effects/slack-message-survives-copy.md, with its plain record upgrades/side-effects/slack-message-survives-copy.eli16.md and its release fragment upgrades/next/slack-message-survives-copy.md.

## Decision-point inventory

None. A failure of the listener is caught whatever it is.

## 1. Over-block

Nothing is refused.

## 2. Under-block

If the copy fails, the rest of the listener is skipped for that one message, as before. The message itself goes on.

## 3. Level-of-abstraction fit

Simplest sound route: catch where the listener is called. A catch inside the database writer would leave the other listeners in the same chain unprotected.

## Framework generality

The change is framework-agnostic: it sits in the Slack adapter and in the route for Slack replies, before and after any session, and has no branch on claude-code, codex-cli or gemini-cli.

## 4. Signal and authority

No new authority. See docs/signal-vs-authority.md.

## 4b. Judgment-point check

No judgment is made. No model call is added.

## 5. Interactions

The degradation report uses the name Telegram already uses for the same failure, so one cause carries one name.

## 6. External surfaces

The Slack reply route answers 200 instead of 500 when Slack has the reply and only the copy failed.

## 7. Multi-machine posture

Machine-local by nature: the failed write happens inside the server that received the message, in the same call, so only that server can catch it. Every machine runs the same code.

## 8. Rollback cost

Revert the commit. No migration or state repair.

## Conclusion

The message no longer depends on its copy.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. The change starts, repeats and sends nothing.

## Evidence pointers

tests/unit/slack-message-logged-dispatch-contained.test.ts, tests/integration/slack-reply-adapter-timeout.test.ts and tests/e2e/mobile-slack-from-app-alive.test.ts.

## Seen before

- **Searched:** every place in the source that calls this listener, the history of the Slack adapter, and open and merged pull requests about it.
- **Found:** pull request #3263 by JKHeadley with this repair, never landed. Telegram's two places and the shared message logger already catch the same failure, and so does one of Slack's three.
- **Differs:** nothing in kind. This carries that repair onto today's main with fewer tests and without the iMessage part.

## Constitution check

One run on this record, completed, two possible violations.

- **Live-User-Channel Proof Before Done.** True: nothing here was shown in a live Slack channel, and the release note says so. The fault needs a database that refuses to write, and making a live agent's database do that would risk real messages. The tests drive the adapter's own code for incoming messages with a faked network, and the real reply route, once also on a server built as in production, with a stand-in for the adapter.
- **An Instar Agent Is Always a Multi-Machine Entity.** The first draft named no reason, so here it is: the failed write happens inside the server that received the message, in the same call, and no other machine can catch it. Each machine that receives Slack messages runs the same code, and nothing is stored or sent between machines.

## Second-pass review

**Reviewer:** an independent reader, a separate Claude agent that did not write the change

**Verdict:** PASS on the code, by reading. It ran no test. Four sentences in the papers said too much and were corrected after the review, and one code comment with them.

1. "The defect is real in HEAD: nothing between SQLite and the two inbound Slack call places or the reply route catches the throw."
2. "All three adapter dispatch places and the reply route are now contained, and a working subscriber sees no change."
3. "By reading, each new test case fails without the repair and passes with it, for the stated reason."

Corrected: the copy exists only when the store for searchable conversations is on; the steps after the copy are skipped too; a failed copy of a reply is only printed; and a reply is doubled only when the retry does not carry the same delivery id.

Added after the review: one end-to-end case for the reply on a server built as in production. The reader did not see it.
