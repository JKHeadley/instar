# Internal Claude calls and sign-in windows start without paid keys of other providers

## What Changed

Short internal questions to Claude, and the two windows that run a Claude sign-in command, now start with the paid keys for Grok, Gemini, Google and OpenRouter set empty, as sessions already do. The server keeps its own environment, and signing in works as before.

## What to Tell Your User

My short internal questions to Claude, and the windows I open to sign in, no longer receive paid keys of other providers that happen to stand in the server's environment. You do not need to do anything.

## Summary of New Capabilities

None. This is a correction.

## Evidence

A stand-in program for Claude reported some of five invented keys on the internal path before the change, and none after it. New cases check, with invented values, that the shared place empties all five names with and without a configured sign-in, that a stand-in program on both question paths receives none of them, and that the server keeps its own. The two sign-in windows are checked in the source text of their start command, not by opening a window. Without the repair the 4 planned cases fail. One test file that names a changed file has a case that runs only with a real, signed-in Claude and was skipped: claude-reviewer-inbound-safety.
