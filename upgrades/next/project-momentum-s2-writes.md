# Upgrade Guide — vNEXT

<!-- bump: patch -->

## What Changed

Project Momentum, step 1, slice S2: the session write routes (docs/specs/project-momentum-registry-additions.md §7 Write). They are off by default.

- `POST /work/projects/:key/momentum/nodes` and `POST /work/projects/:key/momentum/waits` let a project session write its own milestone node revisions and wait records.
- **Who can write.** The caller must present its per-session credentials (`X-Instar-Session-Id` + `X-Instar-Session-Token`, verified by the session credential registry). A session-name header alone is refused. Without the registry (`integratedBeing.v2Enabled` off), the routes answer 503.
- **Which project.** A new resolver works out the session's project. It chains the session record, its Telegram topic or app channel, the conversation key and the Chief of Staff binding. A session is refused for any project except the confirmed, open project it is bound to. An unreadable binding refuses the write (503, retryable).
- **What gets written.** The server stamps the writer role and the conversation key, and ignores any the body names. The body is validated by the S1 validators. A derived field (`done`, `checkAccepted`) or an over-cap value is refused, with the field and limit named. A dropped (rate-limited) emit is reported as not written and retryable.
- `ChiefOfStaffLoop.bindingSummary()` gives a read-only view of a conversation's confirmed binding.

## What to Tell Your User

Nothing changes yet. This lets a project's own session record its milestones and waits once Project Momentum is switched on. No other session can write to that project.

## Summary of New Capabilities

- `POST /work/projects/:key/momentum/nodes` and `/waits` (off by default; session credentials required).

## Evidence

- tests/unit/ProjectMomentumSessionBinding.test.ts covers the resolver: the bound project, a key mismatch, an unknown session, no conversation, an unbound project, a closed project, the app-channel fallback, and a malformed key.
- tests/integration/project-momentum-write-routes.test.ts runs over HTTP. It covers: the writer stamped by the server, body overrides ignored, a missing or bad credential, a name-only header, another project's key, a derived field, an over-cap field, a wait with typed evidence, and 503 for off, no credential registry, an unreadable binding, and a dropped emit.
- tests/unit/project-momentum-wiring.test.ts covers the S2 wiring.
