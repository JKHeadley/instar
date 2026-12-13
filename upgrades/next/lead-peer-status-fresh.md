<!-- bump: patch -->
## What Changed

The verify lead now keeps its view of each test peer current while that peer is running one of the lead's own checks. Before, the lead read a peer's status only when it was about to offer that peer work, and it never offers work to a peer that is already running one of its checks. So for the whole run the lead showed the old snapshot taken just before it handed the work over: the peer looked free, with nothing running and no drain, even when it was busy and its owner had drained it.

Each dispatch tick now re-reads a peer that holds one of the lead's checks, at most once per status interval (30 seconds), before any of the dispatch tick's early exits. This read only updates what the lead shows. It decides nothing: what is dispatched, and when, is unchanged. A failed read is not counted against the peer, and it never cancels or re-sends the running check.

Each peer row in the lead's Local Verify view also gains two fields. statusAgeMs says how old the shown status is, and is null when the status was never read. outstandingAttemptId names the lead's own check running on that peer, which the lead knows without asking the peer.

## What to Tell Your User

The verify lead now shows correctly when a test machine is busy with one of its checks or has been drained, instead of showing it as free. Each machine's entry also says how old its status is, so a stale reading can be recognized.

## Summary of New Capabilities

The lead's peer view shows a peer's real in-flight run and drain during the lead's own attempts. It also shows the age of each status reading and the lead's own attempt running on each peer.

## Evidence

On 11 Dec at 08:38 PT the lead's peer view showed the M5 with no run in flight and its slot free, while the lead's own attempt a7605ff0 (PR #4577) was running there. After a drain was set on the M5 at 16:38Z, the lead's view showed no drain. New unit tests in the peer verifier suite cover the following: a busy peer is re-read after the status interval and the view shows its in-flight run and drain; there is no extra read within the interval; nothing is dispatched to the busy peer even when its fresh status reads idle; a failed read on a busy peer opens no breaker, cancels nothing and sends nothing new; and the age and attempt fields appear on each row.
