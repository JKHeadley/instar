# An open promise can be given the message it answers afterwards: side effects

**Change class:** correction — corrects: observed: on 31 December 2026 the review of requests kept reporting a request as not recorded although an open promise already covered it — surface: PATCH /commitments/:id and the internal letter about stuck requests

Tier 1. Runtime file: src/core/CommitmentMutation.ts, src/core/CommitmentsSync.ts, src/intentAlignment/IntentReview.ts, src/intentAlignment/runtime.ts, src/monitoring/CommitmentTracker.ts, src/monitoring/PromiseReview.ts, src/server/routes.ts, src/data/awareness/overdue-promise-follow-through.md. Test file: tests/unit/intent-alignment-review.test.ts, tests/unit/PromiseReview-giving-up.test.ts, tests/unit/CommitmentsSync.test.ts, tests/unit/commitments-patch-route.test.ts, tests/integration/agent-work-cards-routes.test.ts, tests/integration/commitments-deliver-same-origin.test.ts, tests/e2e/agent-work-cards-alive.test.ts.

- **Harm removed.** The review joins a promise to a request only through the message that was named when the promise was made. If that was forgotten, or if a person sent a second message about the same thing, the request is reported as not recorded again and again. The only way out was a second promise, and a second promise opens a second work card for the same wish, which only the person can take away.
- **Smallest change.** An open promise takes one more message with PATCH and the field answersMessageId. The server looks the message up first. The review then counts the promise for that request too.
- **Left out on purpose.** Nothing is joined because the words look alike. A message that was added cannot be taken off by itself: the way out is to withdraw the promise and make the right one. A finished promise takes none. No card is made, no person gets a message, and the message named when the promise was made stays as it is.
- **Over-block and under-block.** Over-block: a real message can be refused when the server can no longer look it up. Under-block: a real message of the same person about something else can be added by mistake.
- **Failure.** If the message cannot be read, the link is refused and nothing is written. If storing fails, the caller gets the error.
- **Does the server wait?** The check reads the local message store of the machine that owns the promise. A promise on another machine is asked there once, as with every other change of a promise today.
- **Layer and authority.** No new authority. The link gives no permission, and it cannot close, approve or start anything. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The machine that owns the promise checks the message and writes. The list travels with the promise to the other machines. An owner with an older version does not know the field. Then the answer says that it was not applied, and never that it was done.
- **External surfaces.** One more field in PATCH /commitments/:id, one more list in the promise, and two sentences in the internal letter about stuck requests. No page and no message to a person changes.
- **Rollback.** Revert the commit. The list stays in the stored promises and nothing reads it. The requests are then reported as before.
- LIVE: on with the installation.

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

## Framework generality

The server keeps promises and checks messages itself, so it is the same for claude-code, codex-cli, gemini-cli and pi-cli.
