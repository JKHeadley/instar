# First message of a restarted Codex conversation: side effects

**Change class:** correction — corrects: observed: 17 first messages of Codex conversations were pasted and never submitted on one server on 2026-12-22 — surface: a restarted Codex conversation receives its first message

Tier 1. Runtime file: src/core/SessionManager.ts, one check. Test file: tests/unit/inject-refuses-menu-pane.test.ts.

- **Harm removed.** A restarted Codex conversation did not get the message that restores its context. A new one also got no conversation id, and then refused every later message.
- **Smallest change.** Besides the last eight lines, the beginning of this message directly after the last prompt glyph counts as evidence. An old empty prompt, a numbered option or another text further up does not.
- **Which setting removes it.** None.
- **Left out on purpose.** The words of the log line, which name a menu also when only the message was not seen; sending again the messages that were held before this change; any new wait or retry.
- **Over-block.** Less than before. A message whose first line is no longer on the screen stays held.
- **Under-block.** A dialog with no footer, no numbered rows and no prompt glyph, opened below a long message, now gets the Enter. For a short message that was already so.
- **Layer and authority.** The one check that already decided this still decides it. See docs/signal-vs-authority.md.
- **Interactions.** Codex gets a second Enter after 300 milliseconds, behind the same check, as before.
- **External surfaces.** No route, setting or message changes.
- **Multi-machine posture.** Machine-local by design: each server types only into sessions on its own machine.
- **Rollback.** Revert the commit. No migration or state repair.

## Seen before

- **Searched:** the history of src/core/claudeReadinessProbe.ts and of the first-message check, their tests, and the change records.
- **Found:** #4728 added the check, so that Enter never answers a dialog; #4972 restarts a Codex conversation that never got an id.
- **Differs:** the tests of #4728 used a two-line message, so the limit of eight lines was never reached. #4972 restarts such a conversation, but the restart met the same check.
