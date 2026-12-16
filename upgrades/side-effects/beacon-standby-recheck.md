# Side-Effects Review — a non-speaking machine re-checks a commitment once a minute, not every second

**Version / slug:** `beacon-standby-recheck`
**Date:** `2026-12-15`
**Author:** `echo (Small Failures builder)`
**Second-pass reviewer:** `Jobs and Projects (non-author)`

**Change class:** correction — corrects: observed: on 15 Dec 2026 a standby machine's server log grew by about 1,600 identical silent speaker decisions every 2 minutes (Stewardship counted 1,619 in 120 s, about 100 MB a day), because PromiseBeacon re-armed every commitment it may not speak for at the 1 s floor — surface: src/monitoring/PromiseBeacon.ts fire() re-arm on a non-speaking verdict

## Summary of the change

PromiseBeacon.fire() asks the speaker election whether this machine may speak for a commitment's topic. On a silent or deferred verdict, and in the legacy static owner gate, it re-armed with schedule(c), whose floor is 1 s. A machine that may not speak never sends a heartbeat, so lastHeartbeatAt never advances, the due time stays in the past, and every such commitment was re-checked, and logged, every second for as long as that machine was not the speaker. Both re-arms now pass a standby wait: the commitment's effective cadence capped at STANDBY_RECHECK_CAP_MS (60 s, times the dev timer multiplier). schedule() and its 1 s default are unchanged, so every other caller behaves as before.

## Decision-point inventory

- fire(), election branch, verdict not speak (silent or deferred): re-arm after the standby wait instead of 1 s. Verdict logic unchanged.
- fire(), legacy static owner gate (no election wired, owner is another machine): the same.

## 1. Over-block

None: nothing is newly withheld. The only cost is time. A machine that becomes the speaker asks the election again within 60 s instead of 1 s; the election itself may still need several dark checks before it hands over. A deferred verdict (lease mid-flap) re-asks after 60 s rather than 1 s. Normal heartbeat cadence is 20 minutes.

## 2. Under-block

None: the gate is the same; it is consulted less often.

## 3. Level-of-abstraction fit

The fix is at the two re-arm calls that caused the loop, using the existing effectiveCadenceMs. schedule() keeps its general 1 s floor for callers that need it.

## 4. Signal vs authority compliance

No new authority. The speaker election still decides who speaks.

## 4b. Judgment-point check (Judgment Within Floors standard)

No LLM judgment.

## 5. Interactions

lastHeartbeatAt is still written only by a real heartbeat, so a takeover sends once and then follows normal cadence (tested). The escalation path already re-armed with its own floor and is unchanged. The log line in server.ts is unchanged; it simply fires about 60 times less often.

## 6. External surfaces

None. Fewer log lines and fewer election calls on standby machines.

## 6b. Operator-surface quality (Operator-Surface Quality standard)

No operator surface.

## 7. Multi-machine posture (Cross-Machine Coherence)

This is a multi-machine fix: it only changes behaviour on a machine that is not the speaker for a topic. Single-machine installs always get a speak verdict and are unaffected.

## 8. Rollback cost

Revert the commit. No state or config change.

## Migration parity

None needed: product code only, shipped in the build. No config, hook or template change.

## Unverified, stated plainly

The log does not prove how many distinct commitments produced the burst of about 14 a second, and it does not explain the standby machine's wider disk swing. The new tests cover the default 20-minute cadence only, not a short or at-risk cadence.

## Seen before

- **Searched:** the flake-class file, recent PromiseBeacon history on main, open pull requests touching PromiseBeacon or SpeakerElection.
- **Found:** none found for this re-arm (searched 15 Dec 2026); the escalation path got its own floor earlier (CMT-2821).
- **Differs:** the first fix for the non-speaking re-arm.

## Conclusion

A standby machine stops re-checking and logging every pending commitment every second; it asks once a minute, and still takes over through the same election.

## Second-pass review

**Reviewer:** Jobs and Projects (non-author), 15 Dec 2026: CONCUR, static. Both non-speaking returns replace the existing timer without advancing the heartbeat, and the first tick that may speak resumes normal cadence. The minute bounds the next election check for an overdue commitment, not guaranteed delivery, since the election can require several dark observations. Asked for a synthetic topic id and the real deferral reason in the test, both applied in the second version, and noted the tests cover the default cadence only.
