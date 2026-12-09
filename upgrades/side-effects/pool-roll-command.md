# Side effects: one roll command (followers first, lead last) and restart-cut jobs

## What changes

- `scripts/development-release.mjs roll <sha> <agent home>`: checks the signed build's provenance once (npm tag, sha512, sigstore bound to the exact commit and run), then installs it on each follower through the pool, then on the lead, stopping at the first machine that does not come back on the right version.
- A new install route (behind the normal bearer auth; `@write-domain:none` so standbys admit it) that installs one exact signed version through the same gated installer as `installExactVersion`.
- `PeerSteward.ts`: a bounded wait (`rollAhead`) before admission closes, so a roll in progress is not raced by the steward's own repair.
- `JobScheduler.ts`: a run cut after shutdown has begun is booked as interrupted, not as a job failure.

## Side effects, by real harm

- Machine down with no way back: none found. A failed install keeps the previous runnable install; the route answers 500/409 and the roll stops red. Provenance is checked before any install; a red follower ends the roll before the lead.
- Data lost: none. `rollAhead` only waits; it does not drop a verify result or session.
- Owner item or credential: none. Same bearer auth as every route; the tarball comes only from the npm registry for `instar` and must match the sha512.
- Wrong message to a person: none. No chat or dashboard output changes.
- Money: none.
- A real job failure outside a shutdown is still counted; only runs cut after the irreversible shutdown flag are spared.

Pre-existing, not added here (reported to the Chief): `installExactVersion` (the steward's repair path) does not read the Codex downgrade-floor file, and `versionAtLeast` ignores the `-dev` suffix.

## Rollback

Revert the commit. The roll is a new command; nothing runs it automatically.

## Second-pass review

**Reviewer:** independent general-purpose review subagent (non-author), 2026-12-09 00:13 PT

Verdict: no real harm. Read statically: the install route's auth and integrity, failed-install behaviour, PeerSteward's bounded wait, the roll's stop-on-red order and provenance-first check, the JobScheduler shutdown sparing, and the `@write-domain:none` declaration (correct: the route writes no replicated state, and standbys must admit it).
