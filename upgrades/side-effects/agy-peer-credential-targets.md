# Side-effects review: Antigravity peer calls use the shared credential address rules

**Tier:** 2, with the converged spec `docs/specs/agy-peer-credential-targets.md` (the precommit risk floor flagged a config-surface type mention; the Chief of Staff chose Tier 2 with a spec). A new helper file of about 130 lines, the selection and handshake wiring in `src/commands/antigravityWiring.ts`, the holder handshake in `creditVerificationHoldRoute.ts` (status before body, one selection per handshake), one line in `peerReadings.ts` (`defaultPost` refuses redirects), one unit test file, and the spec, report and doc files.
- Review: spec converged at round 6 (six internal perspectives, Codex gpt-6.2-astra every round; Gemini unavailable), report docs/specs/reports/agy-peer-credential-targets-convergence.md; fresh independent code reviewer on the full diff against main: CONCUR, no blocking findings.
- Tests: type check exit 0; tests/unit/agy-peer-targets.test.ts, antigravity-server-wiring, antigravity-peer-readings-and-signin and antigravity-credit-hold-route: 70 of 70 passed (Studio Turns GO ST-2252, 2026-12-03 22:52).

**Change class:** correction — corrects: observed: Antigravity peer calls could send the agent token to a machine-registry address that the shared peer-URL guard would refuse, and followed redirects — surface: those calls use mesh addresses or guard-approved addresses only, with redirects refused

## What changes
- `agyCredentialedPeerTargets` returns the mesh resolver's machines when it returns any. Otherwise it returns only the registry addresses that `isPeerUrlAllowedForCredentials` accepts (kind `last-known-url` with `multiMachine.peerUrlAllowlist`), skipping this machine, and lists each refusal with the guard's reason. A throw while reading the mesh, the registry or this machine's id is `discovery-failed`.
- One refusal log per server warns once per (machine, reason, source) incident, never with the address or token.
- Every token-carrying request in these paths sends `redirect: 'manual'`. The handshake POST returns a 3xx without reading its body and cancels it.
- The holder handshake takes one selection per handshake (`select`): it asks the targets and counts each machine whose address was refused (or a failed discovery) as an unreachable holder. It classifies the status before the body: a 3xx is unreachable, a 404 stays unreachable (older release), `notHeldHere` counts only on a 2xx, other statuses keep today's mapping.

No certified file is edited. No new framework-id literals. No new config key, route or store.

## Behaviour changes to know about
- When the mesh returns no machines, a machine whose only known address the guard refuses is no longer contacted. Readings treat it as a dark peer, as before.
- Intended: such a machine can no longer clear a paid run by answering "not held here" from that address; the run defers at the wall until a guard-accepted address exists. Follow-up for an owner notice and holder membership: CMT-2692 (due 2026-12-10).
- The day-count pull no longer rejects unhandled when discovery throws.

## Signal vs authority
No new authority. Credentials go to fewer places.

## Risks considered
- **A legitimate peer reachable only on a custom domain:** the operator's `peerUrlAllowlist` covers this, as it does for every other peer call.
- **Before this change, unchanged by it:** if this machine's own mesh id is not known yet, the fallback cannot skip this machine's own registry row, so it may ask itself at its own guarded address. Low risk (the token stays on this machine); recorded for CMT-2692.
- **Rollback:** revert the commit.
