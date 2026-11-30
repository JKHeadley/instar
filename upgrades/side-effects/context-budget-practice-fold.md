# Side effects of supervised practice-fold reply capture

The supported Claude Code transcript carries the long handoff request inside a matching paste wrapper. The runner unwraps that pair, then requires exact request bytes and the saved parent, plus a committed Stop summary linked to the assistant response. When the next Telegram prompt reaches the same Claude session, it can end the practice run before the turn starts. The fold's proof and session identity are checked together.

## Over-block

An unsupported transcript wrapper or an unreadable transcript can still leave a fold ungraded. A late internal request whose fold has already ended is blocked at prompt submission. Normal Telegram messages use a different envelope.

## Under-block

An unavailable prompt hook cannot report the incoming turn. In that case the bounded wait and normal cleanup remain the recovery path. The first Studio run established that live wrapper and timing evidence matter.

## Level of abstraction

The transcript matcher owns reply attribution. The hook reports prompt arrival to the active runner, and the runner owns carrier release and lock-window closure.

## Signal versus authority

Under docs/signal-vs-authority.md, a prompt observation is a signal. The existing runner and coordinator own the fold lifecycle. A per-run proof and both session identities bind the signal to their active record.

## Interactions

The runner cancels its wait and records the terminal outcome when the next Telegram turn arrives. It checks for cancellation again after arming and after the judge returns. A practice fold leaves the inbound queue available to deliver the next prompt.

## External surfaces

A Telegram participant whose turn reaches Claude during practice can use tools and receive a reply after the runner releases its restrictions. The ordinary topic path still uses its existing authorization and reply policy.

## Multi-machine posture

Machine-local by design. The machine that owns the live session reads its transcript, holds the practice record and receives the prompt hook. Each synthetic run records its own result.

## Rollback cost

Pause the practice switch or revert the change. No conversion of stored conversation history is needed.

## Independent review

The reviewer found two unrelated edits to hook authentication headers. Both edits were reverted. The reviewer concurred with the fold-specific scope and asked the Studio rerun to verify delivery from the real generated prompt hook to the authenticated receiver. The local end-to-end case exercises the receiver's consumer directly.

## Committing the turn boundary

The Studio's Claude Code 2.1.332 session emitted Stop before writing the final assistant message, Stop attachment and summary, or duration. The refreshed reader waits at most one second for a linked duration record, skips known unlinked metadata, and uses the duration UUID for the request's parent. An intervening conversational record or divergent parent refuses the ask. The lock window starts at the boundary the runner actually uses. An unsupported transcript can still cause a bounded abort.

A known Bash background task can lose its completion notice. Its stale start ceases to block shadow practice after 15 minutes only when a fresh process check reports no tool shell. Unknown starts and other task types remain blocking. The live process and helper checks remain active.

The independent second pass found that the general process probe could report false without observing a pane. The fold now requests a strict result. Missing, malformed, ambiguous, or unobserved pane PIDs leave task evidence unknown. The reviewer concurred after the correction.

## Native paste whitespace

The third Studio practice reached injection on the correct duration parent. The matcher missed Claude Code's blank lines outside the paired paste wrapper. It now trims only the text it tries as a wrapper. The extracted request still has to match exactly and an unwrapped request keeps its original bytes. The prompt hook tolerates leading whitespace when recognizing a stale handoff or a Telegram envelope.

The independent second pass confirmed that only the outer envelope is normalized, exact request-body and parent checks still apply, and the stale-prompt regression exercises the padded wrapper. Fresh-install hook registration is tracked by Easy Setup.

## First-boot queue visibility and audit reasons

On an empty state directory, the boot sweep correctly returns no store. After the queue engine opens its store and acquires tenure, it publishes the same handle for fold counts and carrier cleanup. This uses the existing engine and gate. No second database is opened and a gated-off or failed initial engine does not publish a new store.

The audit records a fixed category for a provider circuit, a rate limit, a call failure, or an invalid verdict. The existing fold log retains these category codes. Provider error text and prompts never become audit detail. Pool-based login selection for internal provider calls remains with CMT-2088.

The independent reviewer concurred that the published handle follows the existing engine lifetime and that fold telemetry contains only fixed audit categories.
