## What Changed

### Fold model calls: locked-down launch, pool login on development agents

- The context fold's three Claude calls (handoff audit, probe questions, grading) now launch with no tools, no setting sources, hooks disabled, a scratch folder and a short environment allowlist, on every agent, whatever login they use. A pool home's hooks, `env` or `apiKeyHelper` can no longer reach them.
- On a development agent (`sessions.internalCallLogin`, dev-gated), the calls run on a pool login chosen in a fixed order: the configured sign-in token, then `sessions.internalCallLoginAccount`, then the pool account with the most room. When none is fit, the call does not start and the fold stops at `no-judge` with a reason. The inherited login and pay-per-use keys are never used.
- A failed pool login is cooled for one poller interval and re-read; a usage limit holds the account until its window resets or a fresh reading shows room; a login the CLI keeps refusing while the pool reads it as fine is reported once and skipped until it changes.
- Readback: `GET /subscription-pool/internal-login` (`?scope=pool` for every machine).
- Spec: docs/specs/internal-call-pool-login.md.

## What to Tell Your User

- Nothing changes in what they see. The fold's three model calls now run with hooks and settings from the login's home switched off, on every agent. On a development agent they run on a pool login, and when none is fit the fold stops and says why instead of falling back to the inherited login or a pay-per-use key.

## Summary of New Capabilities

- `GET /subscription-pool/internal-login` (`?scope=pool`): which login each fold call last used, counts by source, refusals and failed logins, per machine.
- `sessions.internalCallLogin.enabled` (dev-gated) and `sessions.internalCallLoginAccount` (operator-only): the pool-login switch and the optional named account.
