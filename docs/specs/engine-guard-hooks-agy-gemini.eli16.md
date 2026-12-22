# Pre-tool guards for Antigravity and Gemini CLI sessions — Plain-English Overview

> The one-line version: give Antigravity and Gemini CLI sessions the same two safety checks that Claude and Codex sessions already run before every tool call, through one small translator, with no switch to turn them off.

## The problem in one breath

An Instar agent can run its work on several AI engines. Two of them, Antigravity (Google's agent command line, "agy") and Gemini CLI, are launched with every approval prompt switched off so they can work unattended. On Claude and Codex that is safe because two automatic checks run before each tool call. On Antigravity and Gemini those checks are not installed at all, so nothing stands between an injected instruction and a destructive command or an outside action.

## What already exists

- **The dangerous-command check** — a script that reads a shell command before it runs and refuses the clearly destructive ones. Claude and Codex sessions run it today.
- **The outside-operation check** — a script that asks the agent's own server whether a tool that reaches the outside world (for example a browser or a messaging tool) may run right now. Claude and Codex sessions run it today.
- **Antigravity work homes** — each Antigravity account has its own private folder that Instar already writes tool settings into.

## What this adds

One small translator program sits between each new engine and the two existing checks. Each engine describes a tool call in its own format and expects its own kind of answer. The translator rewrites the call into the format the checks already understand, sends a shell command to the command check and an outside tool to the outside-operation check (exactly as Claude does), and turns the answer back into the engine's "allow" or "deny". If it cannot reach an answer for a shell command or an outside tool, it says "deny". The checks' answers mean exactly what they mean on Claude: when the outside-operation check sends the person an approval request, the call is held back until the person approves, and advice-only answers let the call run.

Secondary changes:
- **Antigravity** gets the translator in each account's private settings folder. Instar writes and checks that file before every session or scheduled job and refuses to start one it cannot make right. Any other hook in that folder is left alone.
- **Gemini** gets it in the settings file of the agent's own working folder. Instar marks that folder as trusted for the session (Gemini only runs settings checks in a trusted folder), unless the person has explicitly told Gemini not to trust it, in which case Instar refuses to start the session instead of overriding them. Instar writes only that one file. If the person's own Gemini settings would stop the check from running (for example they switched hooks off), Instar does not override them: it refuses to start that Gemini session on that machine and says why in plain words, naming the file and the setting. Other engines and machines keep working.
- Every call leaves a one-line record (no command text, no arguments), and the agent is told once when an engine version has not been proven yet. An unfamiliar tool that is neither a shell command nor an outside tool runs as it would on Claude, and its name is written to that record.

## The safeguards

**Prevents the check from silently doing nothing.** The two engines ship separately. Antigravity's test ran on 21 December 2026, on an earlier and stricter version; the parts simplified since have automated tests, and the live cases are run again on the released version. Before each one merges, a throwaway test agent on it proves that a destructive command is refused, an outside action the server refuses is blocked, an action waiting for the person's approval does not reach the outside world until they approve, and a harmless command still runs. Every engine fact not yet proven is marked as unproven in the spec, with a decided result for each way the test can come out.

**Prevents a broken translator from waving calls through.** Every failure inside the translator ends in an explicit "deny", it always answers before the engine's own time limit, and on Gemini even a translator that cannot start counts as a "deny". If the translator cannot even write its "deny" as it exits, it exits with an error code, which Gemini also treats as a "deny".

**Prevents damage to the person's own setup.** Instar never edits the person's own or machine-wide Gemini settings, and keeps everything else in the folder settings file it writes. Taking the change back means shipping a translator that allows everything, so nothing left in a folder can block a session.

## What this deliberately does not do

The checks get the same protection here that they have on Claude and Codex today, no more. A project that has its own Antigravity hook still runs; that hook could change a command after the check has read it, which is also possible on Claude. A session that edits its own settings or switches its hooks off mid-session is not hunted down by a timer, and the check files are not watched for tampering between updates; Claude and Codex do not do that either. If that extra protection is wanted, it should be built once for every engine, and it is listed as separate tracked work.

## What ships when

Antigravity ships first and Gemini CLI follows in its own change, each on for every agent that uses it once its tests and its throwaway-agent proof pass. That matches the owner's standing rule that a new engine gets the same protection as Claude and Codex, live after tests, with no staged rollout. Pi (another engine) is a separate change.

## What you actually need to decide

Nothing new: this restores protection Claude and Codex sessions already have. The agent approves the converged spec itself after reading the review report.
