# Side-Effects Review — one "yes to all" confirms the listed engine changes

**Version / slug:** `profile-batched-yes`
**Date:** `2026-12-10`
**Author:** `Echo (Echo Bugs builder helper)`
**Second-pass reviewer:** Gap Fixes (echo-gap-fixes-go-live), message 8f2098fb, CONCUR

## What it touches

- `src/core/ProfileProposalRequests.ts`: new `isBatchProfileApproval` word check; a per-conversation record of delivered clarification lists (`recordShownList`), cleaned up on the existing expiry schedule; new `replyAll` that applies the listed requests one by one and shares the existing per-inbound-message result cache.
- `src/core/handleProfileProposalReply.ts`: the per-request write is extracted into one shared function so the single and batch replies apply identically; new `handleProfileProposalBatchReply`; the production acknowledger routes "yes to all" to the batch only when the caller supplies the owner check.
- `src/commands/server.ts` (Telegram ingress): "yes to all" with a native reply enters the same block as an exact yes; the bound-owner check is shared by both and passed as `authorized` for the batch.
- `src/server/routes.ts` (`clarifyPending`): when two or more eligible requests are listed, the text adds one line naming the reply, and the delivered message id and listed ids are recorded.
- No new route, no config, no stored state on disk.

## The harm it closes

CMT-2196 / failure callout CORR-justinsacstudio-lan-031: moving several related conversations to a new engine made the owner answer each question separately, because a plain yes with more than one pending gets "Which change do you mean?" and nothing could confirm them together.

## Risks considered

1. **A batch approves something the owner did not see.** The batch reads only the request ids recorded with the delivered list it replies to. A request created later is not in that record, so it is never applied (unit test). The list is recorded only when every pending request was eligible and listed, which is the existing condition for showing details at all.
2. **Someone other than the owner says "yes to all".** The ingress still requires an authorized sender, and the batch first checks the bound owner of the confirming conversation; if that fails or cannot be read, nothing is applied and one refusal line is sent (unit test). Each request is then checked again by the same eligibility and placement test as a single yes, inside the same write surface with its own commit-time checks.
3. **Weakening #3653's independence.** Requests stay independent: a plain yes still selects only the request whose question it replies to, and never falls back to another (unit test). The batch is a separate, explicit control word, valid only as a native reply to a delivered list, never as prose, a forwarded message or a reply to anything else.
4. **Stale or expired requests.** Each listed request is checked for expiry and for having been answered already at apply time. Expired ones are named and skipped; already-answered ones are named and not applied twice (unit tests). The list record itself expires with the existing schedule.
5. **Partial failure.** Each request is consumed and applied separately; a failure on one is caught, logged, named in its own line, and does not undo or stop the others (unit test). The reply is ok when at least one change applied.
6. **Duplicate inbound delivery.** The batch result is cached under the same per-message key as a single yes, so a redelivered message returns the first outcome and writes nothing more (unit test).
7. **Message text change.** Only the detailed clarification with two or more items gains a line. The generic clarification sent to a shared or unreadable audience is unchanged.
8. **Mobile app.** The app Yes path (875434d1f4) is the same exact-yes check with any capitalization; it needed nothing and is unchanged.

## Rollback

Revert the commit. The list record is in memory only, so nothing on disk needs cleaning; pending requests keep working with a single yes each.

## Second-pass review

**Reviewer:** Gap Fixes (echo-gap-fixes-go-live), message 8f2098fb, 10 Dec 13:04 PT: CONCUR, no named harm. Ruled out a change applied that the owner did not see listed (the list is captured at delivery as the message id plus exactly the request ids shown; request ids are random and their content never changes after begin, and remind refuses a changed core; a later request is never named; expired, other-source and consumed ones are skipped and named; each applied item goes through the same applyProposal as a single yes). Ruled out anyone but the bound owner (authorized is the source's bound Telegram operator check, fails closed on a throw and runs before any item; each target re-checked through the cross-topic eligibility; forwarded, unrecorded-list, replyTo >= messageId and a plain yes never batch; the reply id dedupes). Note, no hold: the list shows only each change's first line; the full text was in each proposal's own message. One review round, done.
