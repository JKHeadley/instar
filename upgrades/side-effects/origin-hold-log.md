# Side-Effects Review — log the cause before the catch-all execution hold

**Version / slug:** `origin-hold-log`

**Change class:** correction — corrects: observed: an operator-channel send on 12 Dec 2026 (12:45 PT) ended as an unknown outcome held as origin-execution-state-unavailable with no server log line, because the catch-all in the send path discards the error before holding — surface: TelegramOriginService send-path catch-all hold

## Summary of the change
- `src/messaging/telegram-origin/TelegramOriginService.ts`: the first-send block keeps a `stage` label (logical-send-lookup, bind-revision, admit, execute). Before `#hold(operation, 'origin-execution-state-unavailable')`, one `console.warn` gives the operation id, the stage, and a fixed category from the new `executionFailureCategory` (type-error, range-error, syntax-error, error, non-error-thrown). It never reads the error's name, message, cause, stack or code, and never converts the thrown value to a string.
- `tests/unit/telegram-origin/execution-state-hold-log.test.ts` (new): an Error carrying ordinary private text, and a thrown object whose string conversion throws, both still hold with the same reason, log only the fixed labels, and the private text appears in no log line. A table test checks the mapping.

Harm prevented: an operator message that may or may not have arrived, with no recorded cause, so nobody can tell where it failed or prevent the next one (Chief of Staff, 12 Dec, Justin's topic).

## Decision points
- **Log, not change the hold:** the Chief asked only to name the cause. The hold, its reason, and resend safety are unchanged.
- **Fixed labels only (Identity, round 1):** error text in this block can echo private message content that matches no credential pattern, and converting a thrown value can itself throw. So the line carries the stage and a fixed category, never error text.
- **Own car, not folded into held-send-cause:** that car touches the same file and is screening now; this change sits in a different function, so the two merge cleanly.

## Self-action
unbounded-self-action: not applicable. One log line per held send.

## Signal vs authority
Signal only. Nothing reads the line to decide anything.

## Multi-machine posture
The same on every machine; each writes to its own server log.

## Rollback cost
Revert the commit.

## Seen before

Searched: origin-execution-state-unavailable | describeTransportFailure | telegram-origin catch-all hold (the send path, open cars, today's two unknown operator sends)
Found: the held-send-cause car (screen 774), which names the capacity refusal cause on another hold in the same file, and describeTransportFailure, which names transport errors with the same redaction
Differs: this is the remaining catch-all that named nothing. Unlike the transport line, it logs no error text at all, only fixed labels.

## Second-pass review

**Reviewer:** Identity and Security Levels (echo-identity-and-security-levels), an independent session that wrote none of this, 12 Dec 2026. Round 1, 12:54 PT: HOLD on 65f0300f. The catch spans receipt parsing, the store, admission and execution, so exceptions may echo private message text that matches no credential pattern, and a thrown object's string conversion can throw before the hold. Asked for: the operation id, a fixed stage or allowlisted category with a generic fallback, nothing copied from the error, and tests for private text and a non-Error thrown object with the hold unchanged. All done as asked. 12:55 PT, the same round: CONCUR on exact tree a9bd6da6.

> CONCUR exact tree a9bd6da6 for normal screening. The privacy hold is resolved. The new diagnostic uses the operation ID and fixed stage/category literals and does not copy thrown text or stringify the object. The existing hold reason and intentional exception passthroughs remain. Static review and diff check only; typecheck was builder-reported.
