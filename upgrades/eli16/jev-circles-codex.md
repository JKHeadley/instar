# The circling watcher can see Codex sessions

## What this is
Instar runs a quiet research check called the circling watcher. Every few tool actions in a session, it looks at the last fifteen things the session did and asks a small model whether the session is stuck in a loop: trying the same fix for the same failure a third time without progress. It never tells anyone; it only writes a row to a log, so we can learn how often such a nudge would fire and whether it would be right.

## What was wrong
The watcher only knew how to read Claude Code's transcript files. Codex sessions keep their history in a different file (a "rollout" file under the Codex home's sessions folder), with a different record format. The watcher rejected those files and logged "no transcript" once per session. As more project work moved to Codex, the watcher went blind on most of it: on the Studio, 905 of the 949 sessions it could not read were Codex sessions.

## What changes
- The path check accepts a Codex session's own rollout file, with the same safety rules as before: the path must be absolute, normalised, inside a `.codex` home's dated sessions folder, and named for that exact session, checked again after following any symlink.
- The reader understands Codex records. A shell command run from Codex's code mode shows as a command, a patch as an edit of the file it touches, other tools by their name, and a non-zero exit code as an error. Calls that only sleep, wait, plan or read the clock are skipped, just as Claude's to-do list updates are.
- When the watcher would have nudged, it saves the window it judged into a separate excerpt file. The window was already secret-scrubbed before it was sent to the model; the same scrubbed text is saved. The main log stays free of session content, and the excerpt file stops growing at 20 MB.

## What stays the same
The watcher still delivers nothing to any session, person or conversation. It stays dark on ordinary agents and live only on development agents. Claude Code transcripts are read exactly as before, so the earlier measurements stay comparable.

## Safeguards
Only a session's own file is ever read. Every field is scrubbed for secrets before it is cut, and the whole window is scrubbed again before it leaves the machine; a scrub problem sends nothing. Excerpts exist only for would-nudges, which are limited by a 30-minute cooldown per session and a daily call cap.

## What you need to decide
Nothing. This is a measurement fix on a dark research instrument; a revert restores the old behaviour.
