# Upgrade Guide — vNEXT

<!-- bump: patch -->

## What Changed

Adds the fresh reader for the meeting-transcript skill: a library that sends one untrusted meeting transcript to one AI engine call with its tools switched off, then checks that the reply has the agreed shape. Claude runs with its reviewer protections. Codex runs with no local tools and with the prompt kept off the command line. Gemini gains a tool-free mode: a deny-everything policy, no extensions and no MCP servers, a private scratch folder, and the prompt sent only on standard input. If an engine cannot be locked down this way, the reader makes no call and says so. Nothing calls the reader yet. The meeting-transcript route that will call it ships separately.

Under a strict model pin, the Gemini provider now makes one attempt and reports a capacity error with Gemini's own retry time. It no longer waits and retries or switches model. Callers without a strict pin behave as before.

## What to Tell Your User

Nothing changes for your user yet. This is groundwork for checking meeting transcripts with fresh, locked-down AI readers. They will hear about it when the meeting-transcript skill itself arrives.

## Summary of New Capabilities

A fresh-reader library for meeting transcripts makes one locked-down AI call per request on Claude, Codex or Gemini, and Gemini gains a tool-free call mode.
