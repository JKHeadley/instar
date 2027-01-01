# Answers given while a session starts are written down

## What Changed

When your agent answers a question while Claude Code or Codex is starting, it now writes down what was asked, what it chose and why. The note stays on your machine in .instar/logs/startup-answers.jsonl, and the file page does not show it.

## What to Tell Your User

If you want to know why a session of Claude Code or Codex started the way it did, ask me. I can now look up which questions came at the start, what was chosen and by which rule.

## Summary of New Capabilities

Your agent can look up which questions were answered while Claude Code or Codex started, what was chosen and by which rule.

## Evidence

On the main branch exactly 14 of the 44 cases in the three test files fail, each on a comparison: no answer at a start leaves a line, and the file page would show such a file. With the change all 44 pass. The cases drive all four places with invented screens through the real writer into a real file. They check the keys and their order, the written lines, an invented key and an invented login that must not appear, a cleaning that fails, a file that cannot be written, and the file page that refuses the file and its older copy. No real program was started and no real sign-in was used.
