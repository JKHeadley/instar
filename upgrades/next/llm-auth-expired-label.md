# Upgrade Guide — vNEXT

<!-- bump: patch -->

## What Changed

A failed internal model call on an expired Claude login is now labelled `auth-expired`, not `max-turns`. Two faults caused the wrong label. When a `claude -p` call fails, its error message repeats the whole command line, and every one-shot call passes `--max-turns 1`, so the error classifier labelled every failure a turn limit. The sign-in reader also only knew a 401 and "Not logged in", and missed the CLI's "Failed to authenticate: this login reached its time limit and cannot be renewed". The Claude provider no longer copies the command line (prompt and flags) into its error message: it keeps the exit code and signal, its stdout verdicts (`auth: ...`) and, when that is the real cause, the CLI's own `error_max_turns` result. The classifier also ignores the command line any provider repeats after "Command failed:". The sign-in reader has an `expired` verdict; every other output reads as before.

New: `InternalCallLoginHealth`. When the server has no configured sign-in key and the stored login its own checks use stops working, it opens one degradation report per login home (feature `InternalCallLogin`), naming the machine and the login. That covers expired, signed out, rejected and not logged in. The degradation reporter routes it to the operator like any other degradation. Further failures on that login only count. A good call closes the episode. A login still broken after a day reports once more. Agents with a configured key are unchanged, since `ClaudeKeyHealth` already covers them. The call-outcome signal now carries which login a call used (`configHome`, `source`) and accepts more than one listener. A `signed-out` outcome is reserved for the subscription pool's poller.

The key probe and the fresh-login probe read an `expired` verdict exactly as before, so no pool account or key changes state because of this release.

## What to Tell Your User

If the Claude login my own safety checks use ever expires on one of your machines, I now tell you once, naming the machine and the login, instead of the checks quietly switching themselves off. On 29 November that happened on one of your Macs for about a day and nobody was told. The fix is to sign that login in again, and I can walk you through it when it happens.

## Summary of New Capabilities

- `auth-expired` error class for internal model calls; the echoed command line (prompt, `--max-turns 1`, `--output-format json`) no longer picks the label.
- `expired` sign-in verdict from the Claude CLI's own result text.
- `InternalCallLoginHealth`: one operator degradation report per broken login home, for agents without a configured key; closes on the next good call and repeats at most once a day.
- `reportClaudeCallOutcome(outcome, { configHome, source })` and `addClaudeCallOutcomeListener` (outcome `signed-out` for the pool poller).

## Evidence

On 29 November 2026 the M5's health check showed PromptGate failing 786 of 786 calls and UnjustifiedStopGate 138 of 138, almost all labelled `max-turns`. A call made exactly as the server makes it, with Claude Code 2.1.332 and the server's environment, returned `is_error: true`, `api_error_status: null`, exit code 1 and "Failed to authenticate: this login reached its time limit and cannot be renewed". The same call on a working pool login answered normally. Unit tests pin that real output (`tests/unit/ClaudeKeyHealth.test.ts`), the M5 error message labelled `auth-expired` and the bare flag labelled `cli-exit` (`tests/unit/llmErrorClass.test.ts`), the listener chain (`tests/unit/claudeChildAuth.test.ts`), and the monitor's once-per-episode, close-on-ok, daily repeat, key-agent silence and server wiring (`tests/unit/InternalCallLoginHealth.test.ts`).
