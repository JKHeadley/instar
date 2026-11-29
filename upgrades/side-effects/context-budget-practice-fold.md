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
