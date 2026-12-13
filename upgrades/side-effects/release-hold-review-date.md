# Side effects: stable-hold review date (release-tier.json reason line)

Change: one string in `.instar/release-tier.json` (`reason`). `tier` stays `hold`; `setAt` and `setBy` are unchanged.

- Behaviour: none. `scripts/resolve-release-tier.mjs` only echoes `reason` inside its skip message; the decision depends on `tier` alone.
- Harm removed: the hold named a review date that had passed (2 Dec), so it had no date or lift condition anyone could act on (every hold names its basis, lift condition and date).
- New text: review Fri 11 Dec 12:00 PT; lift = enforceable public-side containment, or exact evidence that affected legacy auto-update cases cannot reach the destructive fallback, then disclosure and Identity concurrence again (Identity ce2ee53d).
- Rollback: revert the one line.
