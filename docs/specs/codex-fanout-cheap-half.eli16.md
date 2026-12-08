# Cheaper outbound review while it only watches — plain overview

**What this is.** Every time a Codex session finishes a turn, a background review reads its reply with three separate checks: is anything missing, does it fit the agent's values, and are its links real. Each check was its own call to the Codex model. Right now that review only watches and writes notes; it cannot stop a message. On 7 December, in one busy half hour, these three checks alone made 204 of the 559 Codex calls on the Studio, and every one of the 68 link checks was asked about a reply that had no links in it.

**What changes.**
1. The link check no longer calls the model when a reply has no link. Every rule it applies is about a link, so with no link there is nothing it could find. A reply with a link is checked exactly as before.
2. While the review is in watch-only mode, the checks that still need the model share one call. Each check still writes its own instructions and reads its own part of the answer the same way; only the trip to the model is shared. If the model leaves a check's part out, that check records "no opinion", never "fine".

**What does not change.** When the review is switched to actually stopping messages, every check goes back to its own separate call. A check that is given the recent conversation also keeps its own call, so that conversation is never mixed into another check's request. The one setting `combineObserveOnlyReviewers: false` turns the shared call off.

**Why it is safe.** In watch-only mode nothing these checks say can block or change a message; they only fill a log. The saving in that half hour would have been about 136 calls out of 204.

**What you need to decide.** Nothing. This ships as an ordinary change; the slower parts of the cost fix (replaying the stop check's verdict, the delivery retry's double review, and the two account fixes) follow by Thursday 10 December 18:00.
