<!-- bump: patch -->
## What Changed
The circling watcher (a log-only research check that asks whether a session keeps retrying the same failing fix) can now read Codex sessions. Until now it read only Claude Code transcripts, so every Codex session was skipped: on the Studio, 905 of the 949 sessions it skipped for having no readable transcript were Codex sessions, and those are the sessions now doing most project work. It now accepts a Codex session's own rollout file and reads its tool calls the way it reads Claude's: a shell command shows as a command, a patch as an edit of the file it touches, a non-zero exit as an error, and calls that only wait or read the clock are skipped. When the watcher would have nudged a session, it now also keeps the window it judged (already secret-scrubbed, exactly as sent) in a separate excerpt file, so a person can check whether the nudge would have been right. The main log stays free of session content.

## What to Tell Your User
Nothing changes for you. The background check that measures whether a "you're going in circles" nudge would help can now see the Codex sessions too, and it keeps a short scrubbed excerpt each time it would have nudged so the results can be checked. It still never sends anything to any session or conversation.

## Summary of New Capabilities
The circling watcher measures Codex sessions as well as Claude Code sessions, and each would-nudge keeps a scrubbed excerpt for grading.

## Evidence
Studio log (2026-12-03 copy): since 2026-11-30, 351 of 6,089 rows were no-transcript skips; 905 of all 949 no-transcript skips carry Codex thread ids. A Studio Codex session's PostToolUse hook reported the transcript path `.codex-followme-codex-<account>/sessions/2026/12/02/rollout-<timestamp>-<thread id>.jsonl`, which the old path check rejected. New unit tests cover the Codex path shape (and its rejections), the Codex record formats, a Codex session reaching a real check through the real file reader, and the excerpt file (would-nudges only, cap honoured, main log content-free). A replay over real Codex rollout files on the Mini parsed shell commands, patches, polling and MCP calls into windows.
