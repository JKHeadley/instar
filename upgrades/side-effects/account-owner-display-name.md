# Side-Effects Review — the account-owner screen is answered when it shows the account's name

**Version / slug:** `account-owner-display-name`
**Date:** `2026-12-19`
**Author:** `echo (echo-bugs)`
**Second-pass reviewer:** `Jobs and Projects, independent non-author: CONCUR on the parser and tests (rebuilt both files from the base and the patch, ran all 49 cases with the real readiness classifier)`
**Change class:** `Change class: correction — corrects: observed: on 18-19 Dec 2026, sessions resumed under another login stopped at Claude Code 2.1.347's "This session belongs to another account" screen, logged as unrecognised, because the screen prints the account's display name after the email — surface: a conversation moved to another login carries on instead of stopping at that screen`

## Summary of the change

From Claude Code 2.1.347 the account-owner screen prints the account's display name after the login: "Logged in as  user@example.com (Example Person)", "Copy to user@example.com (Example Person) and continue", and on the confirmation "Copy this session to user@example.com (Example Person)?". The three patterns in `src/core/accountOwnerDialog.ts` required the login to end the line, so both screens parsed as unrecognised and no key was sent. The resumed session then stopped at the screen or was replaced by a fresh one.

Each pattern now takes an optional " (Name)" after the login: `(?:\s+\([^()]*\))?`. Only the login is captured. Everything else is unchanged:
- the Copy row must name the login on "Logged in as";
- every repaint and the confirmation must name the same login;
- rows are chosen by their words, and Enter is pressed only on a re-captured focus.

Tests: seven new cases in `tests/unit/account-owner-dialog.test.ts`, built from screens captured on a throwaway cross-login resume, with the login and name replaced.

## Decision-point inventory

- **Recognising the account-owner screen and its confirmation** — modify — one more known shape (a name in brackets after the login) is recognised; any other shape is still refused, and a refused screen still gets no key.
- No new decision point.

## Seen before

Searched: git history of src/core/accountOwnerDialog.ts and its tests; upgrades/side-effects records for the account-owner screen.
Found: 2026-12-11 (#4570) the screen was first answered, after resumes chose "Exit Claude Code" by accident. 2026-12-14 (#4707) unreadable frames after an arrow key are read again. 2026-12-14 (#4724) Claude Code 2.1.347 printed the footer in lower case, and the case-sensitive test missed every screen.
Differs: this is the third time a wording change in Claude Code's screen has broken recognition. As before, the fix widens the recognised shape by exactly the change observed and keeps refusing anything else, because the screen's text is private to the CLI and a guessed answer could choose "Exit" or "Change login".

---

## 1. Over-block

Over-block decreases: a correct screen that was refused before is now answered. A name that contains brackets, or text after the name, is still refused (a test covers both). That is deliberate: it is a shape not yet seen.

## 2. Under-block

The login comparison is unchanged. A Copy row or confirmation naming another login is still refused, with or without a name, and a test covers each case. The name is never compared; it is shown for people and chooses nothing.

## 3. Level-of-abstraction fit

The patterns are the one place the screen is read. No caller changes.

## 4. Signal vs authority compliance

**Required reference:** [docs/signal-vs-authority.md](../../docs/signal-vs-authority.md)

The parser is a strict recogniser whose only authority is to answer a screen it fully recognises with its one known answer. It still fails closed: an unrecognised shape gets no key and is reported.

## 4b. Judgment-point check

No competing-signals point is added. Recognition stays an invariant with an evidenced basis: the screen is private TUI text, and a wrong key exits or changes login.

## 5. Interactions

- The readiness wait already treats any shape of this screen as a menu, never ready. That is unchanged.
- **The conversation id after the copy:** the copy is a branch with a new id. On throwaway logins, after Copy and Continue, the CLI, its own process record (sessions/<pid>.json) and a scratch UserPromptSubmit hook all reported the new id, and resuming the new id under the same login showed no screen and recalled every earlier turn. instar's managed record is not shown to take it at the first prompt: the shipped hook reporter does not send UserPromptSubmit to the server, and the hook dispatch binds the session_id of the events it does receive (a tool use or the end of a turn, for example). The send-time read of the process record only fills an absent id and leaves an existing one unchanged, so it does not rotate it either. Until such an event arrives, a refresh may resume the old id; that resume shows the screen again, now answered, and starts another branch from the old history, without anything said since the copy. This change does not alter that binding. After installation, the managed record's id is checked against the CLI's new id at the first real cross-login move.
- **Known gap, not changed here:** the resumed-session check goes by tmux name, so a fresh replacement under the same name can pass it. This change makes the resume itself succeed, so the fresh replacement should not be needed.

## 6. External surfaces

None. There is no new route, config key or log line.

## 7. Multi-machine posture (Cross-Machine Coherence)

machine-local-justification: hardware-bound-resource

Machine-local by design: each machine reads the screen of its own tmux panes, and a pane exists only on the machine that runs the session. No state is added.

**Status surfaces:** none added or changed.

## 8. Rollback cost

A revert restores the three patterns once it is deployed. Sessions on 2.1.347 would stop at the screen again, as before this change. Conversations already copied keep their histories; no data, state or installed copy is involved.
