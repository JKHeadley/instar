# Side-Effects Review — never-silent re-drive keeps the agent-signed label (SEC-183)

**Version / slug:** `sec183-redrive-signed-label`
**Date:** `2026-12-09`
**Author:** `Echo (Telegram Parity session, M5)`
**Second-pass reviewer:** `Claude Opus 5.5 fresh-context reviewer subagent (non-author harm pass hp-sec183-a761d855, 2026-12-09 00:56 PT): PROCEED, no real harm`

## Summary of the change

SEC-106 frames an inbound Telegram message that an agent wrote through a person's account as agent-written (the signed label), so the session does not give it the person's authority. The never-silent engine move (`frameworkFallback`, off everywhere today) re-sends the waiting messages into a freshly spawned session on another engine. That re-drive dropped the label: an agent-signed waiting message arrived as the person's own words (SEC-183).

- `NeverSilentStore`: an obligation gains `signedByAgent`. `labelSigned()` sets it; if the label arrives before the message is logged, it waits in a bounded in-memory map (256 entries, 10-minute TTL) and `accept()` picks it up. A label is only ever added.
- `NeverSilentWatcher`: `onSignedInbound()` feeds the store. `buildLabelledRedrive()` returns the re-drive split into Instar's preamble (outside the label) and the waiting messages (inside it), or null when no waiting message was signed. If any waiting message was signed, the whole body is labelled; with more than one signing agent the label says `unknown-agent`.
- `neverSilentWiring` / `server.ts`: the Telegram ingress reports its label to never-silent (`_neverSilentSignedSink`), and the log hook reports the classifier's in-process verdict for the logged message (`resolveSignedByAgent`, `count: false`), so a message that never reaches the ingress label is still covered. `respawnTopic` frames a labelled re-drive through new path `G` (`framingLabel(..., 'G')`), passing the preamble separately, as the live respawn path does (SEC-106 decision 7).
- `signedInbound.ts`: path `G` added to `SignedLabelPath` and its counter.

## Decision-point inventory

One decision changes: whether the re-drive text is framed as agent-written. Inputs are in-process ingress state only, never message text.

## 1. Over-block

Nothing is blocked. The worst case is over-labelling: a person's waiting message sent in the same batch as an agent-signed one is framed as agent-written. That lowers its authority, which is the safe direction, and only in an engine move, which is rare and off today.

## 2. Under-block

- A label held in the pending map is lost on a restart before its message is logged. The log-time classifier check re-derives the label from the same in-process verdict when the message is logged after boot, if the classifier still holds it.
- Obligations persisted before this change carry no label; they predate the feature being switchable on, and the move is off everywhere.
- Only Telegram is wired: engine moves are refused for every other platform (`engine moves need a Telegram topic`).

## 3. Level-of-abstraction fit

The label is carried on the obligation, which already carries the waiting text for the re-drive. Framing reuses `framingLabel` and `respawnSessionForTopic`'s existing `firstMessageLabel`, the same mechanism every other SEC-106 path uses.

## 4. Signal vs authority compliance

The change removes authority from agent-written text; it grants none. The label comes from the ingress classifier (signal already in use), never from text.

## 4b. Judgment-point check

None added.

## 5. Interactions

- `SignedLabelPath` gains `G`; the counter record gains `G: 0`. Readers enumerating paths were checked by the reviewer (see below).
- The unlabelled re-drive is byte-identical to before (`buildRedriveText` unchanged in output; tested).
- `applyFallback` / `respawnTopic` take an optional `labelled` argument; callers without it behave as before.

## 6. External surfaces

None: no route, config key or message format change. The switch record comment in `server.ts` notes SEC-183 no longer blocks turning `frameworkFallback` on.

## 7. Multi-machine posture

Machine-local: obligations and the pending map live with the server that received the message, which is the one that re-drives it.

## 8. Rollback cost

Revert the commit. A persisted `signedByAgent` field on an obligation is ignored by older code.

## Conclusion

Closes SEC-183 for the engine-move re-drive. Ship with the feature still off.

## Second-pass review (if required)

**Reviewer:** Claude Opus 5.5 fresh-context reviewer subagent, harm pass id hp-sec183-a761d855, 2026-12-09 00:56 PT. Read-only read of commit d6f34fd6ec and the code around it.
**Verdict: PROCEED, no real harm.**

It traced: the label and log-row order (the classifier hook runs before never-silent's, both use the same string keys); that a label cannot be forged from text (log-time label is the classifier's signature verdict bound to the text hash; bad stored values degrade to `unknown-agent`, still labelled); the preamble stays outside the label exactly as on the live path; the unlabelled path is unchanged; the only path enumerations are the counter record and `resetSignedInboundCounters` (iterates keys); bounded growth.

Follow-ups:
1. Waiting messages saved before this upgrade carry no label. Taken: the switch note in `server.ts` now says to let them close or clear them before turning `frameworkFallback` on.
2. A restart between the ingress label and the log row loses a pending label; the lifeline resend re-labels onto the saved record, leaving a millisecond window. Accepted, not harmful.
3. Nit: the spawn text says "the latest message" in the singular for a multi-message labelled body. Left as is.
4. Nit: the path G counter counts before the respawn, so a failed respawn still counts. Left as is (counts only, no decision reads it).

The only change after the Mini screen is that comment; no logic changed.

## Evidence pointers

- `tests/unit/neverSilent-sec183-signed-redrive.test.ts`: signed re-drive framed on path G with the preamble outside; label before and after logging; mixed batch; unsigned batch unchanged.
- `tests/unit/sec106-signed-label-carry.test.ts`: path G counter.
- Mini screen msec183 (Studio Turns, 2026-12-09): the four focused files plus readers and rule files, green.

## Class-Closure Declaration (display-only mirror)

- No agent-authored-artifact defect: not applicable. This is a code defect in a re-send path; the new tests are its regression guard.
- `unbounded-self-action`: not applicable. No self-triggered action is added or changed in count or timing. The existing engine-move re-drive (one per incident, owner tap or automatic, already bounded) now only carries a label on the text it already sends.
