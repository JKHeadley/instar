# Side-Effects Review — skip the SETTLING wording check on agent-to-agent sends

**Version / slug:** `settling-skip-agent-sends`
**Date:** `2026-12-11`
**Author:** `Gap Fixes Go Live (echo)`, author helper
**Second-pass reviewer:** see the Second-pass review section

**Change class:** correction — corrects: the pre-send convergence check blocking factual empty-result wording in messages between sessions — surface: shipped convergence-check.sh script

## Summary of the change

CMT-3334, Chief 16013328 decision: "drop the empty-result (SETTLING) wording check from the pre-send convergence check on agent-to-agent sends; keep it on messages to people."

- `src/templates/scripts/convergence-check.sh`: the SETTLING block moves below rule 8 and runs only when both `AGENT_TO_AGENT` (rule 8's existing proof, byte-identical to base) and a new `SETTLING_AGENT_SEND` are empty. `SETTLING_AGENT_SEND` is set only when the command targets `http(s)://localhost` or `127.0.0.1` on 4042 or the configured port at the exact path `/messages/send`, and names no person-facing script or route anywhere (telegram-reply, slack-reply, app-reply, whatsapp, imessage, send-email, sendmail, email-reply, /telegram/, /slack/, /app/, /email/, api.telegram.org, slack.com/api, hooks.slack.com, /messages/relay-agent). It gates SETTLING only and is never read by rule 8 or any other decision.

Harm removed: factual reports between sessions were blocked and rewritten.

## Decision-point inventory

- The SETTLING wording check: now skipped for proven agent-session sends. No other check changes.

## 1. Over-block

Less than before. A send whose URL comes from a variable, or lacks the port, still gets the check, which is today's behaviour.

## 2. Under-block

A /messages/send whose recipient session later relays to a person is not checked at send time; that session's own send to the person is checked.

## 3. Level of abstraction

In the shipped script that holds the check, next to rule 8's existing classification.

## 4. Signal vs authority

Narrows a brittle blocking check; adds no authority.

## 5. Interactions

The SETTLING message now prints after rules 4 to 8 when several fire; tests use toContain, so order does not matter. The regex text is unchanged, so it stays identical to ConvergenceChecker.ts and the PostUpdateMigrator inline fallback.

## 6. External surfaces

None for people: every person-facing path keeps the check.

## 7. Multi-machine posture

A per-agent script file, rewritten on every update on every machine (PostUpdateMigrator.ts:19022-19033 writes convergence-check.sh with no existence check), so all machines converge on update.

## 8. Rollback cost

Revert the commit and ship a patch; the next update rewrites the script.

## Second-pass review

**Reviewer:** fresh non-author reviewer helper of Gap Fixes Go Live, briefed without secrets, read-only (CONCUR at 00:20 PT Fri 11 Dec 2026). It probed sample commands through the worktree script: person-facing paths, chained sends, base64 sends, lookalike paths and other ports are all still caught; a missing or malformed config file falls back safely. One minor gap named (the /email/ route), not holding; /email/ was then added to the list. Nothing else was run.

Tests a screen should run: tests/unit/convergence-check-settling-agent-sends.test.ts, tests/unit/convergence-check*.test.ts, tests/unit/ConvergenceChecker*.test.ts, tests/unit/grounding*.test.ts, tests/unit/PostUpdateMigrator*.test.ts.
