# Upgrade Guide — vNEXT

<!-- bump: patch -->

## What Changed

Agents that run Local Verify across several machines get the lead half of the Line Steward. The lease-holding lead now watches every registered test machine once a minute and names why one is out of the verify line, with enumerated reasons: a version or verifier skew with its exact cause (instar version, Node, policy, protected list or verifier files), a fence record on the machine, memory pressure, unreachable, a restart still pending after a fence was lifted, or an unrecorded disable. A machine out for more than 30 minutes raises one alarm to the configured alarm session with every reason on its own line and what is being done; reminders follow at 2 h, 6 h, then daily at most three times; one alarm each for a repair that failed twice, a machine that flaps, or a lead whose own version keeps changing.

Taking a test machine out of the line is now a record, never a bare config write: `POST /local-verify/peer/fence` writes a fence record bound to the config by a hash, and a direct `peer.enabled` change through `PATCH /config` goes through the same records. A fence with a checkable `clearsWhen` (`until:<ISO>`, `lead-version-equals`, `fingerprint-equals-lead`) lifts itself when its condition holds; a `manual` fence and an unrecorded disable are lifted only by a person or the alarm session. The peer-status now answers on a machine whose Local Verify service was not built, so the lead can tell a disabled machine from an unreachable one, and the lead's heartbeat carries a signed block with its verifier fingerprint components. `PATCH /config` merges the `monitoring.localVerify` subtree deeply, so a `laneShards` patch can no longer wipe `peer.enabled`. `POST /updates/apply-exact` installs exactly one release (loopback only).

Ships behind the development-agent gate (`monitoring.localVerify.selfHeal.enabled`, omitted ⇒ live on a development agent, dark on the fleet); the knobs are written to config with their defaults on update.

## Evidence

Unit: `tests/unit/line-steward-verifier-advert.test.ts` (15), `line-steward-fence-store.test.ts` (15), `line-steward-lead.test.ts` (21). Integration: `tests/integration/line-steward-routes.test.ts` (17, the real routes pipeline over a real config.json and LiveConfig). E2E: `tests/e2e/line-steward-lifecycle.test.ts` (3, two instances built by the production wiring over real HTTP: fence, out-of-line alarm once, lift and back in line, unknown disable, memory wording, standby no-op, signed advert block).

## What to Tell Your User

When one of your test machines stops taking verify work, you now hear about it once after 30 minutes, with the real reason in plain words and what is being done, instead of discovering it days later. Nothing changes for an agent on one machine.

## Summary of New Capabilities

`GET /local-verify/out-of-line?scope=pool` and `GET /local-verify/skew?scope=pool` show every test machine's status and reasons; `POST /local-verify/peer/fence` records why a machine is out and when that ends; `POST /local-verify/out-of-line/<machineId>/ack` acknowledges an alarm; `POST /updates/apply-exact` installs one exact release on this machine.
