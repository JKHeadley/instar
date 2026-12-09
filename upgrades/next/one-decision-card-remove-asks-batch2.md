<!-- bump: patch -->

## What Changed

Several notices asked a person to type a command for work the agent or the system can do itself, and four of those commands did nothing. The asks are gone.

- Health notices in the attention topic no longer end with "Reply fix output", "fix config", "fix registry", "restart", "fix lifeline", "fix scheduler" or "fix telegram". Four of those had no handler. Each notice now says what is wrong in plain words. An update waiting on disk is reported as taking effect at the next restart. Two notices keep their command for now: the shadow install (removing it deletes files in the project folder, so it still waits for "fix shadow") and a missing API token ("fix auth").
- When the server crashes repeatedly and the lifeline pauses fast restarts, its notice is now one plain line: what happened, and that it keeps retrying on its own. It no longer prints crash output, log paths or terminal commands. The long-outage notice does the same, with no list of commands to type. No repair session starts by itself, because that session can edit code and restart the server; `/lifeline doctor` still starts one for a person who wants it.
- The lifeline commands that act (restart, reset, doctor, queue) now answer only senders on the Telegram allowlist when one is set (an id written as text counts the same as a number). Status and help stay open. With no allowlist, nothing changes, so the owner is never locked out.
- A commitment watch that pauses after a long quiet now says so, with no "Reply keep watching" line. The phrase detector that resumed every paused watch in a topic on any matching message is deleted. The agent resumes a watch itself.
- The Threadline hub post no longer asks you to type "open this". It says you can reply there if you want to weigh in.

## What to Tell Your User

I no longer ask you to type repair commands. When something needs fixing and it is safe, I fix it and tell you in one line. If my server keeps crashing, I keep retrying on my own and tell you when it is back. Commands in the lifeline topic that restart or reset the server now answer only you (and anyone else you have allowed).

## Summary of New Capabilities

No new capability. Everything is removed text and removed code, plus a sender check on the acting lifeline commands.

## Evidence

tests/unit/remove-asks-batch2.test.ts checks that the health notices and system-review alerts offer no reply command (the shadow install keeps its command), that the version notice reads "takes effect at my next restart", that the lifeline refuses restart, reset, doctor and queue from a sender outside a set allowlist and allows them with no allowlist, that the circuit-breaker notice carries no commands, terminal steps or log paths, and that the missing-token notice still carries "fix auth". tests/unit/PromiseBeacon-ux-fixes.test.ts checks the pause line has no "keep watching" ask. tests/unit/SlowRetrySentinelEscalation.test.ts checks the long-outage notice starts no repair session and names no lifeline command.
