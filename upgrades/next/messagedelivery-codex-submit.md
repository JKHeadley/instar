## What Changed

Messages one agent sends to another agent's running session (the `POST /messages/send` path, and the delivery notices the server types into a session) now submit reliably in Codex sessions. The delivery layer used to type the message and press Enter once for every kind of session. Codex's terminal interface throws away an Enter that arrives before it has finished taking in the typed text, so those messages stayed sitting, unsent, in the Codex input box until someone pressed Enter.

A Codex session's message now goes through the same typing path the rest of Instar already uses for Codex: after a pasted message it waits 1.5 seconds instead of 0.5 before pressing Enter, it presses Enter twice (the second one is harmless if the first worked), and it records the unsent-draft marker that the stuck-input watcher uses to press Enter later if the message is still sitting there. Claude Code sessions, and sessions whose engine cannot be read, are typed into with exactly the same keystrokes as before. A confined session is still refused before anything is typed, and peer text is still cleaned of control characters first.

The typing code moved out of the server start-up file into `src/messaging/messageDeliveryTmuxOps.ts` so it can be tested directly.

## What to Tell Your User

If one of your agents runs on Codex, messages other agents send it should now go through on their own instead of sometimes sitting in its input box waiting for an Enter. Nothing changes for Claude Code sessions.

## Summary of New Capabilities

Agent-to-agent messages delivered into a Codex session use Codex's submit handling (longer wait, double Enter, stranded-draft rescue), so they no longer strand unsent.

## Evidence

Before: the server's MessageDelivery send typed the text and one Enter with no wait for every framework, while SessionManager's own Codex inject (1.5 s wait, two Enters, stranded-draft marker) was never used on this path. Agent messages to Codex sessions were observed stranded in the Codex composer. The unit tests in tests/unit/message-delivery-codex-submit.test.ts drive the real operations against a real SessionManager with tmux mocked and record the exact tmux calls: a Codex session gets the bracketed paste, `sleep 1.5`, Enter, `sleep 0.3`, Enter and the stranded-draft marker; a Claude Code session gets exactly the old literal send and one Enter. tests/unit/message-delivery-tmux-ops-wiring.test.ts delivers a real envelope through MessageDelivery and shows a Codex delivery reaches SessionManager.sendInput.
