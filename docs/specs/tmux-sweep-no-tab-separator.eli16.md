# Cleaning up finished job sessions when tmux runs without a UTF-8 locale (plain-English overview)

**What this is.** When a scheduled job finishes with an error, its terminal session is kept around briefly so the agent can read how it ended. A background sweep then removes those leftover sessions. This change fixes that sweep, which silently did nothing whenever tmux ran without a UTF-8 language setting (locale).

**What was wrong.** The sweep asks tmux for a list of sessions, one per line, with two fields separated by a tab: the session's name and whether it has finished. When tmux runs with a UTF-8 language setting it prints the tab. Without one, it replaces the tab with an underscore, on every version we tried (3.6a and 3.8). So in that case every line came back as one long word, the sweep never found a finished session, and leftover job sessions piled up. Agent servers started in the background often have no language setting, and neither do our quick test screens, while the Studio's full test run does. That is why the sweep's tests failed only on the screens, wrongly blaming unrelated changes, and that is how this was found.

**What changes.** The sweep now asks for the two fields separated by a plain space, with the one-character "finished" field first and the name after it. That prints the same with or without a language setting. Nothing else about what the sweep removes changes: it still only removes this agent's own finished job sessions, never interactive ones or another agent's.

**Keeping it fixed.** A new test reads every tmux format string in the product code and refuses any that uses a tab or another invisible control character as a separator. This was the only one.

**What it means for users.** Where the agent's server runs without a UTF-8 language setting, old finished job sessions now get cleaned up as intended instead of building up. Elsewhere nothing changes.

**What you need to decide.** Nothing.
