<!-- bump: minor -->

## What Changed

Pull request descriptions longer than the 2,500-character approval card used to get no card at all through the GitHub connector (`too-large`). That left raw `gh` edits, which nothing checks, as the only practical way to change them. Three parts are added, and every part ships switched off:

- **A complete description-edit card** (`trustJourney.prDescriptionCard`). A long `github_update_pull_request` call that changes only the body gets one Face ID card in the Instar app showing every changed character, with control and invisible characters made visible. The approval is bound to the exact old and new text. If the description changes after approval, the approval is cancelled and a fresh card is made. A change too large for one card is refused with `too-large-change` and a suggested cut point; an unreadable live description is refused with `baseline-unreadable`; an edit that changes nothing gets `no-change`; and an edit against a description another approval wrote in the last 15 minutes gets `baseline-taken`, with no card.
- **A check after each edit.** The lease holder reads the description back after every approved edit (long and short) and records whether the approved text landed: match, previous-text, mismatch, not-matched or unknown. It never writes anything back. A result that does not match is re-read up to three times before it counts. A bad result is recorded; the session that made the edit reads it with the closure capability it got back in its own card answer, and the Chief of Staff hears after an hour if it is still open, unless an open replacement card names it (never past a day). A session closes a result with `POST /github/pr-description/readback/:approvalId/resolve`.
- **A shell guard** (`github.prDescriptionGuard.enabled`). It refuses raw description edits (`gh pr edit` with a body, `gh api` and curl PATCH to a pull request, GraphQL `updatePullRequest`) on governed repositories. It refuses only while the readiness check shows the card path working end to end, checked every 15 minutes. If the card path stops working, the guard steps aside and a `pr-description-readiness` health warning names the reason; the warning clears itself once the path works again. While the guard is switched off, readiness does nothing at all.

The trust journal's reader version becomes 4 (2 is the bound board-policy card; 4 reads split parts and full-diff cards). Older machines ignore the new record types, so the worst case on an old machine is an extra approval card.

## What to Tell Your User

Nothing changes until these are switched on. Once they are, a long pull request description edit comes to your phone as one card showing exactly what changes, and you approve it with Face ID. After the edit, I check that GitHub shows exactly what you approved.

## Summary of New Capabilities

- The `pr-description-diff` approval card for long description edits.
- Description readback after every connector description edit, and `POST /github/pr-description/readback/:approvalId/resolve`.
- The raw-description-edit shell guard, active only while readiness is proven.
- The `pr-description-readiness` health warning.
- A daily end-to-end canary for the test agent only (`prDescriptionCanaryJob`, routes under `/github/pr-description/canary/`), whose per-repository records decide readiness. Its routes refuse on any server that is not a fixture test agent, so it never runs on a real agent. The test agent approves its own canary card through a scripted demo-owner route after checking it can write the repository, and serves a read-only canary status route.
- Echo reads the test agent's canary by pulling that status over loopback from a configured fixture source (`trustJourney.prDescriptionCanarySource`: 127.0.0.1 or ::1, a port and the name of a vault secret, never the token), and records each result with its source and time.
- `GET /github/pr-description/readback/results`: the readback results each closure capability was issued for: every unresolved one, and closed ones for 7 days after their closure, each with its closure record.
- A `gh pr edit --title`, `gh api`, curl or GraphQL edit that provably changes only a pull request's title or state is allowed, and recorded as `title-only-allowed`.

## Constitution-check changes (2026-12-08)

- The guard refuses only a command that visibly sets the description; a payload it cannot read (a file, standard input, a variable, a GraphQL text that only names the mutation) is allowed, recorded and reviewed.
- The card's delivery reserve is derived from measured delivery times (since revised to an EWMA, below); an operator setting is used as is and logged. The guard's GitHub lookup gets whatever time its 10-second helper ceiling leaves.
- The canary has two daily budgets: 3 write runs and 12 read-only checks. A canary whose readback is waiting on GitHub's Retry-After stays pending up to 2 hours after its edit instead of failing. Its scripted approval is marked as scripted on its receipt. It runs for as long as the guard is on anywhere.
- Readback reads at most 4 at once, fewer after GitHub rate-limits it. The Chief of Staff's results list shows every unresolved result whatever its age, and closed ones for 7 days.
- Closure capabilities are never posted in a topic (how the caller's reaches it was revised below).
- Readiness backs off a repository whose checks keep failing (15 minutes doubling to a day, breaker at 5 failures, at most 10 repositories a pass). It claims route health only; the canary proves the route, and each real edit's readback proves only that the approved text is present.
- A canary source may name a machine (revised below: that machine's own server pulls and its record replicates).

## Spec-author decisions (2026-12-08, CONST5)

- Hard floors (owner approval before any write, one write per approval, readback after every write, no raw description edit while the guard is on, the canary's write and approval budgets) are fixed; every other number is a default at `trustJourney.prDescription.tuning.<name>`, and each override is logged.
- A GitHub Retry-After past the readback's give-up mark becomes a durable scheduled read at that date, within the read budget, kept across restarts; nothing new is written.
- The delivery reserve is an EWMA over the last 20 measurements times 1.2, never more than 75% of the caller's deadline.
- The caller's closure capability is minted when its card is proposed and returned once in the answer to its own request; nothing is sent to a session by name. The results list is complete only with the Chief of Staff's capability; otherwise it shows only the results whose caller capability is presented.
- Only a linked replacement card (same baseline, naming the result) holds the Chief's notice, never past 24 hours, and its later match closes the result with a record saying so.
- A readback match proves the approved text is present, not who wrote it.
- GraphQL edits are refused only when `body` is a literal key in the inline input, or inside a parsed input variable; otherwise allowed, recorded and left to the readback.
- Oversized edits: a server-carried split (`POST /github/pr-description/split`) and a full-diff card with a private link. The multi-page card becomes an improvement, not a gate.
- The recovery index releases a baseline claim left with no resolution after 10 minutes.
- The canary is configured as a list of repositories with their own budgets, each repository needs its own canary match, its probe passes and half-open window are stored in the journal, and the fixture's own machine pulls its result and the record replicates.

## Constitution-check changes, round 6 (2026-12-08, CONST6)

These changes have not been compiled or run; no tests were run.

- Hard floors are now only: owner approval before any write, one write per approval, a readback after every write (and no write by a readback), no raw description edit while the guard is on, and the journal's replicated entry limit. The open-request cap (3), the canary's daily runs (3), the split part count (20), the readback's deferred reads and the fixture pull brakes are tunable defaults, each with a bounded override (a value above the bound is held at it and logged).
- A split may have parts of any size, a short final part included; its size is checked on the record's real encoded size against the journal's 80 KB entry limit.
- A GitHub Retry-After past the readback's give-up mark gets up to 3 deferred reads within 24 hours of the mark (bounds 8 and 72 hours); never another write.
- The canary and the fixture source accept `::1` as well as 127.0.0.1. The fixture pull backs off exponentially per source and opens a breaker after repeated failures.
- The canary job runs on any configured model, framework and connector tool; haiku and the GitHub connector are only the default.
- Readiness no longer reads the server credential's push permission (round 8 wording: the canary shows the route is reachable and the bytes landed, not who wrote them). Without a private view or documents surface, readiness puts the guard in observe mode (record and read back, not refuse), and the full-diff card falls back to an attached document where the documents surface is on.
- An opaque raw edit gets a scheduled readback against the last known description, recorded and raised when it changed or nothing was known.
- A request refused with `baseline-taken` is kept and proposed by the server when the earlier edit settles.
- After a restart the server re-issues a Chief capability for a result with no caller capability, so it can still be withdrawn by id.
- Every closure capability reads only its own result; `?scope=all` is refused.
- Graduation may count equivalent fixture evidence for a case that never occurs in development, judged by both reviewers.
- A "Ruled divergences" section records that a readiness lapse or an unreachable server keeps the guard refusing, as a decision tied to closing the raw-edit hole.

## Constitution-check changes, round 7 (2026-12-08, CONST7)

These changes have not been compiled or run; no tests were run. Where they differ from round 6 above, round 7 wins.

- Every number lives once, in the tuning module; other modules re-export it, and the spec names the tunable everywhere except its one table. Override ceilings are gone except one taken from a measured outside limit (GitHub's 100 concurrent requests); the rest are soft budgets that make work wait, not refuse. The split part count has no ceiling, and a record's size is measured as its exact journal line.
- Kept description requests (a held baseline, a full owner queue, or an unreadable description) drain on every readback pass with their own backoff (round 8: past the attempt budget they pause and the Chief is told; a request that cannot be written is refused, see round 8). The agent is never told to call again.
- After a restart the Chief's capability is re-issued for every open result, including ones with a caller capability.
- A canary write breaker: after consecutive failed connector writes, no write run (half-open included) until a readback match or an operator reset (`trustJourney.prDescriptionCanary.writeBreakerResetAt`); passing probes alone do not re-admit writes.
- The suspicion reader has its own per-pass budget; unread pull requests are carried to the next pass, with no age cut.
- Readiness and the canary claim only that the route is reachable and the approved bytes landed, not which account wrote them.
- On an installation with no full-diff surface, a server outage keeps observe (round 8: derived from the config, not a cache); undelivered guard records are kept and re-posted.
- The results route pages (`limit`, `cursor`, `next`) with no capability count cap, and `?history=1` shows a holder's own closed results however old.
- The section 7 test text now matches section 4's per-result scope, and `::1` is accepted everywhere.

## Constitution-check changes, round 8 (2026-12-08, CONST8)

- "Kept" is answered only once the whole request is a durable journal record; any lead machine drains it after a restart or lease move. A request that cannot be kept is refused with a plain reason: too large to keep, too many waiting edits (new count and byte budgets), or not recorded. Nothing is held only in memory.
- Kept requests that keep failing pause instead of giving up: still kept, retried every 30 minutes, the Chief told once. Retiring one is a decision (`trustJourney.prDescription.retireWaiting`). The drain has a write breaker.
- An unresolved baseline claim is released only on proof its claimant cannot dispatch (lease epoch moved, process restarted, or the claiming call returned), and the release fences the claimant; age alone releases nothing.
- During a server outage the guard decides observe from the agent-wide config only; the machine-local mode cache is gone.
- Where no governed route can complete (no read credential or access, a connector that cannot write, card off, no approval path, the canary write breaker open, or no canary source), the guard observes instead of refusing.
- Upgraded installations with no canary source get `github.prDescriptionGuard.enforcement: 'after-readiness'`: the guard observes each repository until its first canary match.
- After a corroborating probe the canary write breaker admits exactly one fenced trial run.
- Every GitHub Retry-After is honoured at its stated time within the read budget; the deferred-read count (`readbackDeferredReads`) is gone.
- Readiness wording everywhere is "route reachable, bytes landed"; the reader version is stated once (4); the canary run budget has no override ceiling, stated once.
- Graduation needs representative raw-edit coverage, not an explanation for every raw-edit record.

## Constitution-check changes, round 9 (2026-12-08, CONST9)

- The test matrix now matches the guard rules: where no approved route can work (no credential, no access, no approval path, card off, connector cannot write, no canary source), the guard watches instead of refusing.
- Kept edits are carried through to the write: once the owner approves, the server messages the asking session (bounded retries, then the Chief) with where to read the approved text, so nobody has to remember and resend it. A new approved-text route serves it (removed in round 10: the text now travels in the message).
- Settling a canary run that already wrote is never blocked by the canary's run budgets.
- The canary write breaker stops admitting trial runs after two failed trials, until a reset or a real (non-canary) edit reads back.
- Re-issued Chief capabilities are bounded across restart loops: none re-sent while a delivered one is still valid, a backoff between attempts, and a per-pass limit.
- A claim is released at once when there is proof; the ten-minute wait is only a fallback.
- The canary pull size limit and the waiting-edit limits are derived from the journal's measured sizes.
- A GitHub retry time past the readback budget gets one last read at that time, within a fixed seven-day outer bound.
- A historical edit with nothing to compare against is judged by the reviewers, not an automatic veto at graduation.
- Readiness is per agent: the test agent's canary proves its own route only.

## Constitution-check changes, round 10 (2026-12-08, CONST10, the last spec round)

- The approved-text route is removed: the approved text now travels only inside the server's own message to the session that asked (or privately to the Chief of Staff's session), so an approval id plus the shared token reads nothing.
- Those messages, and the new result messages, go only to a session running on this machine right now, while this machine holds the lease.
- A conflicting edit around an approved one is reported as a conflict, never as a match; GitHub offers no conditional update, so the dispatch is bracketed by a live read just before the write and the readback after it.
- After a machine takes over, it waits two minutes before making any approved description edit, so the previous machine's edit has either landed or its record has arrived.
- A paused kept edit stops reading GitHub until a reset, a GitHub credential change, or a newer approved edit on that pull request (a full queue resumes when there is room).
- The split route caps the request size before reading it and the number of parts right after (100 by default).
- Every refused canary call writes a local trace line first.
- When the server finds no approved route can work for a repository (for example the connector cannot write), it writes that reason to the agent's settings, so the shell guard keeps watching instead of refusing during an outage.
- Results are pushed to the session that asked; polling still works but is no longer needed.
- The spec now lists the remaining judgment bounds and how an operator changes each ("Constitution check residuals").

## Evidence

The evidence below predates the 2026-12-08 spec-author decisions; those changes have not been compiled or run yet.


Built to `docs/specs/pr-description-route.md` (converged at the six-round cap with no security findings). On the M5, through the heavy-turn wrapper: tsc clean; unit 129 files, 3196 of 3196 passed; integration 8 files, 111 of 111 passed; e2e 5 files, 9 of 9 passed, including the resolve route's 401 against the real server.
