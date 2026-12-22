# Pre-tool guards for Antigravity sessions: Plain-English Overview

**Change class:** capability — ladder: not applicable: brings Antigravity onto the guard floor Claude and Codex run, default-on with no switch under the owner's 2026-12-01 no-phasing rule

> The one-line version: Antigravity sessions now run the same two safety checks that Claude and Codex sessions already run before every tool call, through one small translator, with no switch to turn them off.

## The problem in one breath

An Instar agent can do its work on several AI engines. One of them, Antigravity (Google's agent command line), is started with every approval prompt switched off so it can work unattended. Running unattended is safe only when two automatic checks look at each tool call before it runs, the same two that Claude and Codex sessions run, so that an injected instruction cannot turn into a destructive command or an unapproved outside action.

## What already exists

- **The dangerous-command check**: reads a shell command before it runs and refuses the clearly destructive ones.
- **The outside-operation check**: asks the agent's own server whether a tool that reaches the outside world may run right now, and holds it for the person's approval when the rules say so.
- **Antigravity work homes**: each Antigravity account has its own private folder that Instar already writes tool settings into.

## What this adds

- **One translator.** Each engine describes a tool call in its own format and expects its own kind of answer. The translator rewrites the call into the format the two checks already read, sends a shell command to the command check and an outside tool to the outside-operation check, and turns the answer back into the engine's "allow" or "deny". If a check cannot answer, it says "deny". Advice from a check lets the call run, whatever its wording.
- **Antigravity**: Instar writes the translator's hook into each account's private settings folder before every session or job, checks it, and refuses to start a session it cannot set up. Any other hook found there is left alone.
- **Gemini CLI is not covered yet.** Its half of the approved design ships as its own change, because its live test needs a sign-in route that costs nothing. Until then Gemini CLI sessions run as they do today, without these two checks. <!-- tracked: CMT-5634 -->
- **The two other ways to run a command are read too.** Antigravity can also run a command by typing into one that is already running, or through a small script. Both are now read by the command check. A project with its own hook still runs. Such a hook could change a command after it was checked, which is also possible on Claude.
- **A record of each call** (no command text, no arguments), and a warning to the agent when an engine version has not yet been proven, once; nothing is blocked by it.

## Seen before

- **Searched:** pull requests, specs and tests for pre-tool guards on Antigravity
- **Found:** #4249, open since 2026-12-04, which carried this for Antigravity and Gemini CLI together
- **Differs:** this is its Antigravity half on current main; it replaces that half and adds no second mechanism

## The safeguards

- **The check was proven live.** On 21 December 2026 a throwaway test agent on Antigravity showed that a destructive command is refused, an outside action the server refuses is blocked, an action waiting for approval does not reach the outside world until it is approved, and a harmless command still runs. That test ran on an earlier, stricter version; the parts simplified since have automated tests, and the live cases are run again on the released version. <!-- tracked: CMT-5649 -->
- **A broken translator blocks rather than allows.** Every failure it can catch ends in "deny", before the engine's own time limit. If the translator is killed from outside before it answers, the tested Antigravity version blocks the call. One case is outside its reach: if its file is removed while a session is running, that session's calls are allowed until the next start, which refuses while the file is missing.
- **It can be taken back out.** A release that ships a translator which allows everything is enough; nothing left in a folder can then block a session. <!-- tracked: CMT-5649 -->
