# Side effects: re-offer after a real problem (rollout step 4, reason 1, voice-unreadable)

**Change class:** capability — ladder: entry: recommendedServices.reoffers

**STANDARD.** About 10 source files: a new pure module `src/recommended/reoffers.ts`, a `reoffer` row type in the signed ledger, route wiring, a config type, and a signal in the shared voice transcription wrapper plus two channel call sites. New unit, integration and e2e tests. Ships dark.

## Summary
`src/recommended/RecommendedServicesLedger.ts` gains `ReofferRow` (`event` / `pending` / `offered`, exact validation, `evidenceRef` a fixed token, never text). `src/recommended/reoffers.ts` is the deterministic floor from docs/specs/recommended-services.md ("Re-offering after a no" reason 1, "Real-problem events"): the choice must be `no` or an unanswered delivered offer, the problem after it and fresh (30 days), per kind+service cool-off 90/180/360, one re-offer a day across services, spent on delivery, reservations released after 7 days. `recommendedServiceRoutes.ts` adds `handle.recordProblem(kind, evidenceRef)` and a send step after the first list on each regular check. `VoiceTranscription.transcribeAudioFileDetailed` signals `voice-unreadable` on `TranscriptionUnavailableError`; WhatsApp's pre-check path signals too.

## Phase 1: decision point?
Yes: when to message a person who said no. Deterministic only, no model. reofferJudge (reasons 2 and 3) is not in this change.

## 1. Over-block
A problem during a cool-off is not queued for its end; it simply doesn't count. A later problem after the cool-off asks. This is stricter than "waits", deliberately, so a stale problem never surfaces months later.

## 2. Under-block
A crash between send and the delivered row can repeat one re-offer (accepted in the spec's Bounds). Other problem kinds (address down, every AI door down, lost secret, state loss) are not wired yet, so those problems don't re-offer.

## 3. Level-of-abstraction fit
Rules are a pure function over the replicated ledger, so every machine reaches the same answer. Sending reuses the first list's sender (`sendOfferList`, no buttons) and its reach check.

## 4. Signal vs authority
Signal only. A re-offer never changes the choice fold; only a confirmed yes does. The voice signal never throws into a channel.

## 5. Interactions
Shares the regular check's tick with the first list; separate in-flight guard and one-hour resend wait. Older versions reject the new row type at ingest (`invalid`), so a mixed fleet just ignores re-offer rows; no choice is affected.

## 6. External surfaces
With the switch on: at most one Telegram message a day to the owner's lifeline topic. With it off (default): none.

## 7. Multi-machine posture
Rows replicate with the existing `recommendedServices` store. Any machine records a problem; only a machine that can reach the person (lease and channel) reserves and sends. A new holder resumes a reservation.

## 8. Rollback cost
Turn the switch off, or revert. Rows already written stay in the ledger and are ignored by older code.

Member rollback (#3536, slices C and D): Turn re-offers off on sending machines before reverting. Leave them off while an older sender could resume a pending C or D offer it cannot format. A reservation expires after seven days. A revert leaves ledger rows and local outage data in place. Only code with the restore check attempts to clear a valid marker on the first tick with a ledger and owner, even with offers off. A revert can leave the marker behind. (Why: the ledger accepts re-offer rows by kind syntax, and `nextReoffer` resumes a pending reservation before checking its kind, so an older sender that lacks the C or D template would throw in `renderReoffer` on an unexpired C or D reservation.)

## Slice B: `secret-lost` (boot check)
`findUnresolvedSecrets(config)` in `src/recommended/reoffers.ts` walks the loaded config (bounded depth 8) for `{ "secret": true }` placeholders that survived the merge with the encrypted store. `recommendedServiceRoutes.ts` runs it once per server start (first tick with a ledger and an owner) through the new `unresolvedSecrets` dep and records `secret-lost` / `boot`, which re-offers Bitwarden under the same floor. Paths never reach the ledger or a message. Checked against the live Echo config: no false positive (zero unresolved). Over-block: a secret lost mid-run is only seen at the next start. Under-block: the CLI restore marker named in the spec is not built here; it lands with `state-loss-risk`. A check that throws is reported under `RecommendedServices.reoffer` and that start isn't counted. Dark behind the same switch.

## This PR lands two slices
This PR carries slice C (`state-loss-risk`, restore marker) and slice D (`address-repeatedly-down`, tunnel give-ups). Both are dark behind `recommendedServices.reoffers.enabled`, with the one exception named under slice C.

## Slice C: `state-loss-risk` (restore marker)
New `src/core/restoreMarker.ts` (`state/restore-marker.json`: time and snapshot id only). `BackupManager.restoreSnapshot`, used by both the CLI restore and the restore route, writes it after the file copy; a write failure only warns and never fails the restore. **The marker is written even with the re-offer switch off**: `restoreSnapshot` does not read the switch, so every completed snapshot restore attempts the write (time and snapshot id only, a few bytes). Once a ledger and owner are available, the first eligible check per start tries to clear a readable marker even when disabled. No re-offer is triggered while disabled. A retained marker can be seen on a later start: the check waits for a ledger and an owner, skips an unreadable marker, and only reports a failed clear, so a disabled start with no owner can leave a valid marker for a later enabled start within 30 days. With the switch on, the check records `state-loss-risk` / `restore` when the marker is under 30 days old, `github-state-backup` has no verified pass on this machine, and the pool lists no other machine (unknown self id counts every machine, leaning to "a copy exists"). Over-block: a restore on a multi-machine agent never asks, by design. Under-block: a restore done by hand-copying files leaves no marker. All existing BackupManager tests pass unchanged.

## Slice D: `address-repeatedly-down` (tunnel give-ups)
`routes.ts` subscribes to `TunnelManager`'s `lifecycle` event through `outageCounter()` (`src/recommended/reoffers.ts`), which calls `recordAddressOutage()` once per real outage. An outage counts only when the address was seen up (a move into or out of `active` or `relay-active`; the "out of" case covers a listener attached late) and the self-heal then gives up (`exhausted`). The tunnel's own 15-minute retry loop after giving up (exhausted -> starting -> exhausted) is the same outage and is not counted again; a start where the address never came up counts nothing, and an intentional stop (any move to `idle`) clears the flag, so a restart that never comes up counts nothing. The handle keeps the last outage times per machine in `state/recommended-service-setup/address-outages.json` (at most 3 numbers; reset after a problem; written via temp file + rename, the temp file removed on error), so a restart keeps the day's count. Three within 24 h records the problem (an outage exactly 24 h old is outside the window). `ProblemKind.alternate` + `serviceForProblem`: Tailscale first, Cloudflare once Tailscale is a yes or this kind already re-offered it, nothing once both are yes. With the switch off, outages are not even counted. Under-block: the spec's new Tailscale health probe is not built, so an agent whose address is Tailscale itself never trips this; an outage that starts and ends while the server is down is not seen.
