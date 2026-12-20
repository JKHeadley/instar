# Side-Effects Review — reply scripts resolve the auth token from the vault after a rotation

**Version / slug:** `reply-vault-fallback`
**Date:** `2026-12-18`
**Author:** `echo (echo-bugs)`
**Second-pass reviewer:** `independent non-author reviewer subagent (two rounds, converged), then the Identity session as reader of the live relay (two revisions, concurred)`
**Change class:** `Change class: correction — corrects: observed: after an auth-token rotation on 18 Dec 2026, sessions started before it got 403 "Invalid auth token" from every reply script, and 401 with the env token unset, because no reply script asked the vault — surface: replies from long-running sessions keep sending after a token rotation`

## Summary of the change

The five reply templates (`src/templates/scripts/{telegram,slack,app,whatsapp,imessage}-reply.sh`) previously used the session's start-up copy of the token (`INSTAR_AUTH_TOKEN`) first. Their only fallback was `authToken` in `.instar/config.json`, which secret externalization reduced to a placeholder. After a rotation, every long-running session could no longer reply.

Each template now:
- resolves the token in process from the vault (`secret-get.mjs authToken --pipe-fd3`) when none is present, before the first request;
- on the auth middleware's exact pre-handler refusal (HTTP 403, `error: "Invalid auth token"`), resolves the vault value and retries once with the same delivery id.

Slack, app, WhatsApp and iMessage now also send the Authorization header on curl's stdin instead of argv. Slack and app send their bind and origin credentials the same way. Every script turns tracing off at entry.

`PostUpdateMigrator` and `SlackReplyRelayInstaller` list the prior shipped Telegram and Slack template SHAs. The WhatsApp and iMessage markers move to `vault-fallback`, so all six installed copies are refreshed. Tests:
- a new four-template test file;
- the Slack no-temp-file test now reads the header from stdin;
- a test proves the iMessage send token reaches the confirmation body once and never curl's arguments;
- the iMessage migrator fixture carries the new marker.

## Decision-point inventory

- **Reply-script token choice** — modify — a missing token, or the exact stale refusal, now resolves the vault value. Every other outcome is unchanged.
- **Retry after the stale refusal** — add — at most once, and only after the refusal that proves no route handler ran.
- **Stripped-launch guard** — add — the vault is never read when `INSTAR_ORIGIN_OMITTED` is present or `INSTAR_AUTH_TOKEN` is set but empty (SEC-107 launches).
- **Scoped-credential guard** — add — `pak_`, `dst_` and `mps_` tokens are never replaced.
- **Memory-scope, port and installed-home guards** — add — the vault is never read for `person-*`, `place-*`, `none` or unknown scopes; never when the port in use differs from the installed home's config port; and the resolver is never taken from the caller's working directory.

## Seen before

Searched: git history of src/templates/scripts/*-reply.sh for secret, argv, vault and secret-get; upgrades/side-effects records for reply-script credentials and the vault; this change's own review and screen record.
Found: 2026-12-14 (#4716) the Telegram reply script moved its credentials and message text out of process arguments; the other four reply scripts kept the Authorization header in curl's argv, and none of the five read the vault. 2026-12-18 (Pacific) this change's revision 4 screen failed three test files (an agent-id header rule, the Telegram advisory test whose fake curl prints no status line, and the bound Slack test); revision 5 corrected all three. 2026-12-18 (Pacific) both non-author reviews held revision 5: the iMessage confirmation call carried the single-use send token in curl's -d argument, and the group record overstated the rollback and the memory scope; revision 6 corrected both.
Differs: this extends the stdin credential handling of #4716 to Slack, the app, WhatsApp and iMessage, including the iMessage send token, and adds what #4716 did not have: an in-process vault read for a missing or refused-as-stale token, with one retry only after the pre-handler refusal.

---

## 1. Over-block

No block/allow surface: over-block is not applicable. The change only adds a way to succeed where the script previously failed. A stripped or scoped session gets exactly today's refusal.

---

## 2. Under-block

The installed-home binding covers the vault lookup only. Slack and app still take legacy defaults (port, projectName) from the working directory, as before.

A machine without `node`, or without the resolver, keeps today's refusal. The script prints no value.

---

## 3. Level-of-abstraction fit

The reply scripts are the place the session token is chosen. The vault resolver is the existing, supported primitive for reading the current value in process, so the change uses it and does not re-implement it.

The server-side refusal is reused as the signal. No new endpoint or probe is added.

---

## 4. Signal vs authority compliance

**Required reference:** [docs/signal-vs-authority.md](../../docs/signal-vs-authority.md)

- [x] No — this change has no block/allow surface.

The retry decision keys on the server's own structured refusal. It does not block anything; it only decides whether one extra attempt is safe.

---

## 4b. Judgment-point check (Judgment Within Floors standard)

No static heuristic is added at a competing-signals point. Every new decision is an invariant with an evidenced basis:
- **Retry only after the pre-handler refusal:** the alternative is a double send.
- **Never widen a scoped credential:** the alternative is privilege broadening.
- **Never read the vault for a stripped launch:** the alternative defeats SEC-107.

---

## 5. Interactions

**Telegram:**
- The retry runs before the existing status handling, which then sees the final response unchanged. The recoverable-class queue, the 408 and 409 paths and the outcome lookup see only that final response.
- The lookup and the failure event use the token that succeeded.
- The origin credential is still added only to the reply call.

**Slack and app:** delivery-id idempotency is unchanged. The retry reuses the same id.

**iMessage:**
- Only `validate-send` may retry. Nothing is sent before it.
- The confirm call, which runs after `imsg` sends, is never retried.
- The confirm call's body, which carries the single-use send token, goes to curl on a private pipe, so the token is not in argv.

**Hermetic tests:** reply-script tests that strip `INSTAR_*` and use a plain config token never reach the resolver.

---

## 6. External surfaces

There is no new route or config key. Two lines become visible:
- one stderr line when a retry happens, which shows no value;
- a new marker comment line in the WhatsApp and iMessage templates.

The token is never placed in argv, stdout, stderr or a log.

---

## 7. Multi-machine posture (Cross-Machine Coherence)

machine-local-justification: physical-credential-locality. Each machine resolves its own vault and talks to its own server, and there is no shared state.

**Status surfaces:** none added or changed.

---

## 8. Rollback cost

A revert restores the previous templates. Installed copies stay on the new version until a later template lists this version's SHA, and they keep working, because the new behaviour is a strict superset. No data migration and no agent state repair are needed.
