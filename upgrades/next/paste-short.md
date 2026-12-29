# A short message reaches a Codex session as it was written

## What Changed

A message says "count: for i in $(seq 1 3)": it is pasted and arrives like that. The server sends the command "/goal clear": it is typed, and Codex carries it out.

## What to Tell Your User

A short message to a Codex session now arrives exactly as you wrote it.

## Summary of New Capabilities

None. This is a correction.

## Evidence

A message of one line was typed into Codex key by key. Codex offers names of skills and files while somebody types, and took one of them into the text. In a repeat with the same text only three of six typed messages arrived at all; pasted, six of six arrived unchanged. A one-line text with "$(" is pasted and gets both Returns after the wait; a command of Codex is still typed; so are the answers "2" and "n" of a person; the empty text is only a Return, at once. On the release this change is built on, no case fails: 17 test files with 283 cases on Linux, and three of them with 178 cases on a Mac as well. Without the change exactly one changed case fails, on its own check. With the first version of this change exactly three cases fail: the typed answers "2" and "n", and the empty text. Types of the whole program are green. The terminal is a stand-in in these cases. The harm and the repair were measured with a real Codex, version 0.180.
