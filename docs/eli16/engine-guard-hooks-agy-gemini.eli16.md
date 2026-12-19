# Pre-tool guards for Antigravity and Gemini CLI sessions: Plain-English Overview

> The one-line version: Antigravity and Gemini CLI sessions now run the same two safety checks that Claude and Codex sessions already run before every tool call, through one small translator, with no switch to turn them off.

## The problem in one breath

An Instar agent can do its work on several AI engines. Two of them, Antigravity (Google's agent command line) and Gemini CLI, are started with every approval prompt switched off so they can work unattended. Running unattended is safe only when two automatic checks look at each tool call before it runs, the same two that Claude and Codex sessions run, so that an injected instruction cannot turn into a destructive command or an unapproved outside action.

## What already exists

- **The dangerous-command check**: reads a shell command before it runs and refuses the clearly destructive ones.
- **The outside-operation check**: asks the agent's own server whether a tool that reaches the outside world may run right now, and holds it for the person's approval when the rules say so.
- **Antigravity work homes**: each Antigravity account has its own private folder that Instar already writes tool settings into.

## What this adds

- **One translator.** Each engine describes a tool call in its own format and expects its own kind of answer. The translator rewrites the call into the format the two checks already read, sends a shell command to the command check and an outside tool to the outside-operation check, and turns the answer back into the engine's "allow" or "deny". If it cannot reach an answer, it says "deny".
- **Antigravity**: Instar writes the translator's hook into each account's private settings folder before every session or job, checks it, and refuses to start a session it cannot set up. The existing settings health check also flags any other hook found there.
- **Gemini**: Instar writes the hook into the settings file of the agent's own working folder and marks that folder as trusted for the session (Gemini only runs settings hooks in a trusted folder). If the person's own Gemini settings would stop the check, Instar does not override them: it refuses to start Gemini on that machine and names the setting. Other engines keep working.
- **A record of each call** (no command text, no arguments), and a warning to the agent when an engine version has not yet been proven, so it re-runs its test.

## The safeguards

- **The check cannot silently do nothing.** Before merge, a throwaway test agent on each engine proves that a destructive command is refused, an outside action the server refuses is blocked, an action waiting for approval does not reach the outside world until the person approves, and a harmless command still runs.
- **A broken translator never waves calls through.** Every failure inside it ends in "deny", and it always answers before the engine's own time limit.
- **The person's own setup is respected.** Instar never edits the person's own or machine-wide Gemini settings, keeps everything else in the folder file it writes, and keeps that file out of commits.
- **It can be taken back out.** Instar records which folders it wrote on each machine. The cleanup for a rollback release is already written and tested, waiting to be switched on if it is ever needed. <!-- tracked: CMT-2710 -->
