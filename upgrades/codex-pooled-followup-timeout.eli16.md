# Test what happens when a Codex account lookup times out

When the test reads the running session’s Codex account setting through tmux, it can now supply a timeout directly. The test checks that the message stays unsent, even when a matching conversation exists in the default account. This change only adds test coverage.
