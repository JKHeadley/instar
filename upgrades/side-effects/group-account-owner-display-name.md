# Side-Effects Review — Group: the account-owner screen is answered when it shows the account's name

**Version / slug:** `group-account-owner-display-name`

**Change class:** correction — corrects: observed: on 18-19 Dec 2026, sessions resumed under another login stopped at Claude Code 2.1.347's "This session belongs to another account" screen, logged as unrecognised, because the screen prints the account's display name after the email — surface: a conversation moved to another login carries on instead of stopping at that screen

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| The account-owner screen and its confirmation are recognised with an optional " (Name)" after the login | account-owner-display-name.md | Only the login is captured and compared; a mismatched login, or any other unseen shape, still gets no key; rows are chosen by words, and focus is verified before Enter |

This group has one member. It names its reviewers and records its decision points and rollback. The group's self-action assessment follows below.

## Decision points
- **Base:** main f552f299. The member is one commit on that base.
- **Scope:** src/core/accountOwnerDialog.ts (three patterns and their comments); tests/unit/account-owner-dialog.test.ts (seven new cases); the member record, this record, the plain overview and the release note.
- **Tier:** 1. Small and fully reversible by a revert; no new authority, no state.

## Seen before

Searched: git history of src/core/accountOwnerDialog.ts and its tests; upgrades/side-effects records for the account-owner screen.
Found: 2026-12-11 (#4570) the screen was first answered. 2026-12-14 (#4707) unreadable frames after an arrow key are read again. 2026-12-14 (#4724) Claude Code 2.1.347's lower-case footer was missed.
Differs: this is the third Claude Code wording change that has broken recognition. The fix again widens the recognised shape by exactly the observed change and refuses anything else.

## Self-action
unbounded-self-action: none; none added: the answer's existing bounds are unchanged: per attempt at most 3 moves on the first screen and 2 on the confirmation, and 2 Enters; at most 3 attempts per readiness wait

## Signal vs authority
The recogniser keeps its one narrow authority, answering a fully recognised screen with its single known answer, and still fails closed.

## Multi-machine posture
machine-local-justification: hardware-bound-resource

Machine-local by design: each machine reads its own tmux panes. Nothing is replicated or proxied.

## Rollback cost
A revert restores the three patterns once it is deployed, and sessions on 2.1.347 stop at the screen again. Conversations already copied keep their histories; no data, state or installed copy is involved.

## Second-pass review

**Reviewer:** Jobs and Projects, independent non-author: CONCUR on the parser and tests. The new conversation id after the copy: on throwaway logins the CLI, its process record and a scratch prompt hook reported it, but the managed record is not shown to take it at the first prompt (the shipped reporter does not send that event; the dispatch binds the id from later events such as a tool use or the end of a turn). That binding is unchanged here, and the managed id is checked after installation at the first real cross-login move.
