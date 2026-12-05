# Cleaning up finished job sessions on tmux 3.6a (plain-English overview)

**What this is.** When a scheduled job finishes with an error, its terminal session is kept around briefly so the agent can read how it ended. A background sweep then removes those leftover sessions. This change fixes that sweep, which silently did nothing on machines running tmux version 3.6a.

**What was wrong.** The sweep asks tmux for a list of sessions, one per line, with two fields separated by a tab: the session's name and whether it has finished. tmux 3.8 prints the tab. tmux 3.6a replaces it with an underscore. So on 3.6a every line came back as one long word, the sweep never found a finished session, and leftover job sessions piled up. Several of our test machines run 3.6a, and the sweep's tests failed on exactly those machines while passing on the Studio, which has 3.8. That is how this was found: the screening runs kept wrongly blaming unrelated changes for these failures.

**What changes.** The sweep now asks for the two fields separated by a plain space, with the one-character "finished" field first and the name after it. That prints the same on every tmux version. Nothing else about what the sweep removes changes: it still only removes this agent's own finished job sessions, never interactive ones or another agent's.

**Keeping it fixed.** A new test reads every tmux format string in the product code and refuses any that uses a tab or another invisible control character as a separator. This was the only one.

**What it means for users.** On machines with tmux 3.6a, old finished job sessions now get cleaned up as intended instead of building up. Nothing changes on machines with 3.8.

**What you need to decide.** Nothing.
