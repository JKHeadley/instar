# Project Momentum peer-address policy

**Change class** `correction`

Project Momentum uses the existing peer-address policy at its cross-machine request boundary. The standing policy and the configured allowlist govern admission. An unavailable peer uses the existing unavailable-peer result.

## Side effects

- Over-block: registered addresses permitted by the standing policy remain eligible. An unavailable address follows existing retry handling.
- Under-block: this correction inherits the standing policy's scope.
- Level: checks are made at the caller boundary using the shared policy.
- Signal and authority: the existing policy is authoritative for address admission. The caller consumes its verdict. See [Signal vs Authority](../../docs/signal-vs-authority.md).
- Interactions: local reads use their existing local route. The change introduces no new request path or configuration.
- Rollback: revert this change. It has no state migration.
- Verification: the existing wiring suite covers allowed and unavailable peers.
