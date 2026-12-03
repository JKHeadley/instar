<!-- bump: patch -->
## What Changed

Needs-you adapter (b), with the owner-admission gate switched on (`needsYou.ownerAdmission.enabled`, off by default). Two kinds of Work Board ask can now be finished in place by `in-place-v2` clients: a card that needs the owner's approval by the board's own rule (not agent-internal), offered as an approval bound to the card's current material hash, and a question with fixed options from a session bound to that card's own conversation, offered as an answer. Each row carries the card's full title, its hash, the question text and the path of the card's own read. Every other Work Board row stays exactly as today. Work Board questions now record who wrote them (a bound session, a project session, or the agent's bearer token), stamped by the server and never taken from the request; older questions have no writer and stay as today. A Chief of Staff project's own session can put one fixed-choice question on its wait card through `POST /chief-of-staff/projects/KEY/question` (read the open episode with `GET` on the same path). It works only on the Chief of Staff lease holder, only for an open answer wait, and an exact retry returns the original question id. In schema 2, a Chief of Staff "waiting on you" row is dropped only when its own wait card is in the same list for the same wait episode.

## What to Tell Your User

Nothing changes unless the Needs-you cleanup is switched on. When it is, a card that waits for your approval, or a project question with a few fixed answers, shows in your Needs-you list as that exact ask. On the dashboard it opens the card, where you approve or pick an answer; phone and Mac app versions that support it will let you answer right in the list. Everything else stays where it was.

## Summary of New Capabilities

- Approve a Work Board card or pick an answer to its question from the Needs-you list (in-place clients; the dashboard opens the card).
- A Chief of Staff project's session can ask the owner a fixed-choice question on its wait card.

## Evidence

`tests/unit/needs-adapter-b.test.ts` (53 tests): the writer stamp and its validator; the question action's holder, binding, cleared-wait, exact-retry, stale-question, stale-episode, restart-after-append and takeover-between-check-and-append cases; admission of approvals and option questions with every §6 negative case; and one row per card only for the same episode, through the real composer.
