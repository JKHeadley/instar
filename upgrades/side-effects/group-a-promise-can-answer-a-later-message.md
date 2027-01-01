- **Harm:** the review joins a promise to a request only through the message that was named when the promise was made. If that was forgotten, or if a person sent a second message about the same thing, the request is reported as not recorded again and again. The only way out was a second promise, and a second promise opens a second work card for the same wish, which only the person can take away.
- **Smallest change:** an open promise takes one more message with PATCH and the field answersMessageId. The server looks the message up first. The review then counts the promise for that request too.
- **Left out on purpose:** Nothing is joined because the words look alike. A message that was added cannot be taken off by itself: the way out is to withdraw the promise and make the right one. A finished promise takes none. No card is made, no person gets a message, and the message named when the promise was made stays as it is.

# Side-Effects Review — Group: an open promise can be given the message it answers afterwards

**Version / slug:** `group-a-promise-can-answer-a-later-message`

**Change class:** correction — corrects: observed: on 31 December 2026 the review of requests kept reporting a request as not recorded although an open promise already covered it — surface: PATCH /commitments/:id and the internal letter about stuck requests

## Summary of the change

CommitmentMutation.ts checks the message and adds it, for local and forwarded changes alike. routes.ts takes the field and refuses it beside other fields. CommitmentsSync.ts keeps only whole and different message ids in the copy on another machine. IntentReview.ts joins promises by the list, and for messages from the app it finds the matching event of the same conversation. PromiseReview.ts treats such a promise like one a person asked for. runtime.ts connects the app store. The awareness note tells an agent when to use it.

## Composition

The single member is upgrades/side-effects/a-promise-can-answer-a-later-message.md, with its plain record upgrades/side-effects/a-promise-can-answer-a-later-message.eli16.md and its release fragment upgrades/next/a-promise-can-answer-a-later-message.md.

## Decision-point inventory

Does this message exist, did a person write it, is it the same person, and is it in the conversation of the promise? These are lookups in the message store. Whether the promise answers the message is the decision of the agent that sends the request.

## 1. Over-block

The gate looks back 30 days in Telegram, so an older message is refused. So is a forwarded message, because its words may be somebody else’s, and a message that is too long for the gate or looks as if it holds a password or a key. In these cases everything stays as it was before this change.

## 2. Under-block

The server checks that the message is real, whose it is and where it was written. It cannot check whether the promise really answers it. A wrong link keeps the promise open longer and hides the request from the report until the promise ends. It never marks a request as done. A link cannot be taken off yet. The way out is to withdraw the promise with its reason and make the right one.

## 3. Level-of-abstraction fit

Simplest sound route: The link belongs on the promise, because the promise travels between machines and both reviews already read it. The check sits in the one writer of promises, so a local and a forwarded change follow the same rule.

## Framework generality

The server keeps promises and checks messages itself, so it is the same for claude-code, codex-cli, gemini-cli and pi-cli.

## 4. Signal and authority

No new authority. The link gives no permission, and it cannot close, approve or start anything. See docs/signal-vs-authority.md.

## 4b. Judgment-point check

No model call.

## 5. Interactions

A request whose promise is still open does not count as done. With the added link this now also holds for messages from the app, so a request that looked finished can come back as open after the installation. The review of promises no longer gives up such a promise without the person’s word, and a second new day needs the reason and the name of who it waits for.

## 6. External surfaces

One more field in PATCH /commitments/:id, one more list in the promise, and two sentences in the internal letter about stuck requests. No page and no message to a person changes.

## 7. Multi-machine posture

The machine that owns the promise checks the message and writes. The list travels with the promise to the other machines. An owner with an older version does not know the field. Then the answer says that it was not applied, and never that it was done.

## 8. Rollback cost

Revert the commit. The list stays in the stored promises and nothing reads it. The requests are then reported as before.

## Conclusion

One wish keeps one promise and one card, also when the person writes about it more than once. The eleven planned cases show it before the merge. After the installation the session that ordered it gives two open promises their message. The next report must no longer name those requests, and the number of cards must be the same as before. It also counts how often a link is refused.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. Each link is written once. A repeated request changes nothing. The list ends with the promise.

## Evidence pointers

tests/unit/intent-alignment-review.test.ts, tests/unit/PromiseReview-giving-up.test.ts, tests/unit/CommitmentsSync.test.ts, tests/unit/commitments-patch-route.test.ts, tests/integration/agent-work-cards-routes.test.ts, tests/integration/commitments-deliver-same-origin.test.ts, tests/e2e/agent-work-cards-alive.test.ts. The eleven planned cases show it before the merge. After the installation the session that ordered it gives two open promises their message. The next report must no longer name those requests, and the number of cards must be the same as before. It also counts how often a link is refused.

## Seen before

- **Searched:** the review of requests, the review of promises, the promise store and its copies on other machines, the gate that checks a message before a card is made, earlier changes and open pull requests.
- **Found:** the gate already checks whether a message exists, who wrote it and in which conversation. The review already joins promises by message.
- **Used again:** that gate, that join, the one writer of promises, and the existing way to a promise that lives on another machine.
- **Not a repeat:** eleven planned cases fail without the change.

## Constitution check

One completed run on 1 January 2027 at 02:52 Pacific, 113 standards, seven possible points, all answered.

- **May a promise end at ten messages (Judgment Within Floors)?** Changed: only a cut for damaged lists remains. The first version refused the eleventh message, and that would have forced the second promise this change avoids. The list now ends at one hundred. The writer and the copy on another machine share that one number, so a copy never drops what was accepted.
- **Why are older messages, long messages and messages that look like a password refused (three points)?** These refusals are not new. Every promise that names its message when it is made passes the same check. This change calls that check and adds no rule of its own. A refused message stays where it is, and the request stays in the report.
- **Why can a wrong link not be taken off?** This is a missing piece and not a decision against it. A wrong link makes a person’s request look covered. The way out that exists today is to withdraw the promise with its reason and make the right one. Taking a single link off gets its own change when the first wrong one is seen.
- **Why does a finished promise take no message?** No change of a finished promise is accepted today, whatever the field. It can be opened again with a reason and then take the message.
- **Why must a second new day name who it waits for?** This is the existing rule for a promise that a person asked for. The name can be the agent itself, so work without an outside party can still get a new day.

## Second-pass review

**Reviewer:** Small Failures read the code, Jobs and Projects read whether it does what was ordered, both by 1 January 2027. Neither wrote any of the code or the cases, and neither ran the tests. Jobs and Projects gave the order and drafted this record.

**Verdict:** PASS

1. The message is checked by the same gate that checks a message before a card is made. Nothing is written when the check fails.
2. The message named when the promise was made is not touched, so no card can come from a later link.
3. The first version put the event of an app message into the internal letter where the server expects the message. It now names the message, and a case holds that.
4. Small Failures asked for two sentences here. A request whose promise is still open no longer counts as done, so a request that looked finished can come back. And the case data used a real first name, which is now an invented one.
5. The server cannot know whether the promise really answers the message. A wrong link hides the request from the report until the promise ends, and it never marks it as done.
6. The limit of messages on one promise was ten in the first version and is now one hundred. Small Failures read these lines again and kept the verdict. Both sides take the same messages, and a damaged list is cut to its first hundred on the copy.
