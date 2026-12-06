# Side-Effects Review — a decision document's answer comes back to the asking conversation

**Version / slug:** `doc-answer-to-asking-conversation`
**Date:** `2026-12-04`
**Author:** `Echo (session echo-one-decision-card)`
**Second-pass reviewer:** `not required (Tier 1: no gate, sentinel or lifecycle decision); an independent reviewer subagent still read the diff`

**Change class:** correction — corrects: CMT-2751 — surface: a decision document made by an owner-reach session in its own owner-only conversation now lives in that conversation, so the owner's answer message and the session notice reach the conversation that asked instead of Lifeline

## Summary of the change

`POST /docs` without `primary` from an owner-reach session (audience `open`, `owner` or `system`) set the document's home conversation to `deps.ownerConversation()`, the owner's default (Lifeline), even when the session runs in a conversation of its own. A document's decision answer follows its home:
- the app sends the owner's answer message to the document's primary (document-decisions §3.4);
- `AgentServer.documentDecisionApplied` → `documentNotifySession(f.primary, …)` injects the session notice (§3.5).

On 2026-12-02 19:28 the Chief of Staff's ask on doc cc0922b3 was therefore answered into Lifeline topic 2.

Fix (`src/server/documentRoutes.ts`): in the fallback branch, an agent caller whose place maps to a conversation (`conversationOfPlace`) that is owner-only gets that conversation as primary. Otherwise the fallback is unchanged (`ownerConversation()`). A new read-only `DocumentService.isOwnerOnly(ref)` exposes the same `team.ownerOnly` rule that `create()` already enforces for owner-reach callers.

Files:
- `src/server/documentRoutes.ts`: default branch only.
- `src/documents/service.ts`: `isOwnerOnly`, read-only.
- `tests/integration/documents-routes.test.ts`: owner-only own conversation → own; shared own conversation → owner default; explicit primary still wins; the existing system-session test is unchanged.
- `tests/unit/documents-decisions.test.ts`: `isOwnerOnly` both sides, plus a malformed reference.
- `tests/e2e/documents-alive.test.ts`: on the real server's production wiring (Lifeline topic 7), an owner session in `telegram:topic:42` gets home `telegram:42`; a system session and the bearer still get `telegram:7`.

## Decision-point inventory

No gate, block or allow decision changes. This is a default-value change for where a new document lives. `create()`'s existing refusal (`primary-wider-than-caller` for an owner-reach caller and a non-owner-only primary) still applies, and the new default can only pick a primary that passes it.

## 1. Over-block

No issue identified. Nothing is refused that was accepted before: the new default is chosen only when it is owner-only, which is exactly the condition `create()` checks.

## 2. Under-block

- **The question is asked later from a different conversation.** A document made in conversation A whose ask is set later by a session in conversation B is still answered into A. The ask row does not record who asked. Recording it would change the replicated `decision-ask` row and the app's send destination (an app-repo change). The incident and every current caller create the document with its question in one request (`POST /docs` with `decision`), and that case is fully covered. A session that moves a document between conversations already has `move`.
- **An owner-reach session whose own conversation is shared** keeps the owner default. That is deliberate: it is the privacy rule, not a miss.
- **Read-only pages copied into documents** (`readablePages.ts`, `/view` replacement) still default to `ownerConversation()`. They carry no decision ask, so the defect does not arise there.

## 2b. Spec wording

`docs/specs/instar-document-viewer.md` already says `primary` "defaults to the calling session's conversation" (line ~256). This change brings owner-reach sessions in line with that sentence. §3.9 item 3 says owner-reach sessions "always have a place, the owner's own conversation". That still holds: an owner-only topic is one of the owner's own conversations. The spec is owner-approved, so its text is not edited in this PR.

## 3. Level-of-abstraction fit

The home conversation is chosen once, at creation, in the route that already owns that default (§3.9). Both delivery paths read the home and need no change. Fixing it in the two delivery paths instead would make a decision's answer go somewhere other than the document's own conversation, and would split the document across conversations.

## 4. Signal vs authority compliance

Not a decision point: no detector and no blocking authority. Required reference `docs/signal-vs-authority.md` read. The privacy authority, `create()`'s owner-only check, is reused, not duplicated: the route asks the same rule through `isOwnerOnly`.

## 5. Interactions

- **Confined sessions** (not owner-reach) already default to their own conversation through the earlier branch, unchanged.
- **System sessions** (scheduler, lifeline, agent-to-agent) have no place, so `conversationOfPlace('')` is null and the owner default stays. The existing test pins this.
- **The bearer** (no session) is not an agent principal, so the owner default stays.
- **`derivedFrom` copies** still overwrite primary with the source's home after this branch, unchanged.
- **Session-context documents block:** documents now appear in the asking conversation's block instead of Lifeline's. That is intended: the session that asked sees the state of its own ask.

## 6. External surfaces

The only visible change: a document made by an owner-reach session in its own owner-only topic now opens in that topic, and its decision message and notice arrive there. No route shape, response field or config changes. The app is unchanged: it already sends to the document's primary.

## 7. Multi-machine posture

Replicated, unchanged. The primary is written once into the document's signed creation row, which replicates like every document row. Every machine reads the same primary for the notice (`documentDecisionApplied` on whichever machine runs the topic's session).

`team.ownerOnly` (`AgentServer.documentTeamDeps`, ~11446) is read on the creating machine. It answers owner-only (true) in three cases:
- the team service is missing;
- team access is off;
- the team log is null.

The first two are correct: with no team, no person but the owner reads any conversation. The third fails open. If team access is on but this machine's team log cannot be read, a topic team members can read would count as owner-only. Then an owner-reach session in that topic would get the topic as its default home.

This is not new. `create()` relies on the same answer today for an explicit `primary` from any owner-reach caller, and for the owner default itself. The new default makes the gap reachable without the caller naming a conversation. Narrowing `ownerOnly` to refuse on an unreadable team log would change it for every caller, including the explicit-primary and owner-default paths. That is tracked as CMT-2752 (fail closed when team access is on and the log is null). It was handed to echo-identity-and-security-levels, who owns team access, on 2026-12-04 at 14:12 PST, and is due Wed 9 Dec 18:00 PST.

## 8. Rollback cost

A one-line revert of the default branch, in a patch release. Documents created while the change was live keep their home, which is a valid owner-only conversation. They can be moved with the existing `move` route if anyone wants them elsewhere. No data repair.

## Second pass

Not required (Tier 1). An independent reviewer subagent read the diff and this artifact before commit; its verdict is recorded in the PR description.
