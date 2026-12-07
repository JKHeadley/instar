---
title: Which login the fold's model calls use
---
The context fold's three Claude calls (the handoff audit, the probe questions and their grading) launch locked down on every machine: no tools, none of the login's own settings or hooks, a scratch folder, and only a short list of environment names. On a development agent they also run on a pool login chosen in a fixed order: a configured sign-in token, then the account named in the config, then the pool account with the most room. When no pool login is fit, the call does not start and the fold stops at `no-judge` with a reason (`no-usable-account`, `all-cooling-down`, `mac-locked`, `home-settings-unsafe`, `metered-key-not-approved`). The inherited machine login and pay-per-use keys are never used for these calls.

Read which login served each call, never guess:

```
curl -H "Authorization: Bearer $AUTH" http://localhost:{{port}}/subscription-pool/internal-login
curl -H "Authorization: Bearer $AUTH" "http://localhost:{{port}}/subscription-pool/internal-login?scope=pool"
```

The reply lists, per call kind, the last attempt and the counts per login source since the window started. `enabled: false` means the pool-login part is off here and the calls use today's login choice (still locked down). A login the CLI keeps refusing while the pool reads it as fine is reported once and skipped until it changes.

Spec: docs/specs/internal-call-pool-login.md.
