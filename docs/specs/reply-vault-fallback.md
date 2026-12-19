---
title: "Reply scripts resolve the auth token from the vault after a rotation"
slug: "reply-vault-fallback"
author: "echo (echo-bugs)"
---

# Reply scripts resolve the auth token from the vault after a rotation

## Problem statement

After an auth-token rotation, a session that started before the rotation cannot reply on any channel. The four reply templates (`src/templates/scripts/{telegram,slack,whatsapp,imessage}-reply.sh`) take the token from `INSTAR_AUTH_TOKEN` first and otherwise from `authToken` in `.instar/config.json`. Since secret externalization, that config field holds only a placeholder. None of the templates calls the vault resolver (`.instar/scripts/secret-get.mjs`).

Observed on the Studio on 18 Dec 2026, after a sign-in token rotation:
- With the inherited token, a reply returns 403 `{"error":"Invalid auth token"}`.
- With the variable unset, it returns 401: the placeholder is skipped and no token is sent.
- An in-process vault read works.

The same shape is confirmed on origin/main 545cce14. PR #537 made the scripts read the env token first, which is why a stale env token now wins over the vault.

## Proposed design

Each of the four reply templates gets the same two shell functions:
- **`resolve_vault_token`** runs `node .instar/scripts/secret-get.mjs authToken --pipe-fd3 3>&1 >/dev/null 2>/dev/null` from the agent home. Telegram does this in a `cd "$AGENT_HOME"` subshell. The other three already run from the agent home, because they read `.instar/config.json` relative to it. The resolver resolves the vault relative to its working directory and refuses unless fd 3 is a private pipe. The value lands only in a shell variable, never in argv, stdout, stderr or a log. Resolver stderr is discarded. The function returns 1 when the resolver is absent, fails or yields an empty or multi-line value.
- **`is_scoped_token`** matches the scoped bearer prefixes the auth middleware recognises: `pak_` (project-app keys), `dst_` (dashboard sessions) and `mps_` (mobile/peer sessions).

**When the vault is read:**
1. **Missing.** No token from env or config (config holds only the vault placeholder). The vault is resolved before the first request, so no retry is involved.
2. **Stale.** The first request returned HTTP 403 with body `error == "Invalid auth token"`. That body is emitted in one place (`src/server/middleware.ts`, the final refusal before `next()`), so no route handler ran and nothing was sent. The vault is resolved and, if its value differs from the refused one, the same request is retried exactly once. Telegram and Slack reuse the same `X-Instar-DeliveryId`. For iMessage only step 1 (`validate-send`) may retry; step 3 (the confirm call after `imsg` has really sent) never retries.

**Never:**
- **Never on another outcome.** No retry follows a curl failure, a timeout, any other 401 or 403 body (`Missing or invalid Authorization header`, `Invalid session token`, `Invalid or expired dashboard session`, `not-available-to-this-session`, `step-up-required`, `agent_id_mismatch`), a 5xx, or an unparseable body.
- **Never for a credential-stripped launch.** SEC-107 launches the feedback executor and job-result triage with `INSTAR_ORIGIN_OMITTED` and a blanked `INSTAR_AUTH_TOKEN` on purpose. If the marker is present in any form, or the env token is set but empty, the vault is never read. Such a session can therefore never regain the agent token through a reply script.
- **Never to widen a scoped credential.** A token with a scoped prefix is never replaced, even on `Invalid auth token`.

**No token in argv.** Telegram already sends headers on stdin (`ir_curl`). Slack, WhatsApp and iMessage put the bearer on curl's command line today. Each now sends the Authorization header through `--header @-` on stdin, written by the builtin `printf`. Their other headers and bodies are unchanged.

**Telegram preflight and outcome lookup.** The advisory preflight stays fail-open; on the exact stale refusal it refreshes the token once (see App reply above). The outcome lookup and the failure event run after the reply call, so they already use the vault token whenever the retry replaced it.

**Identity's rules (identical in all five scripts).** The vault is read only when every one of these holds:
- **Memory scope:** `INSTAR_MEMORY_SCOPE` is empty, `owner`, `system` or `open`. `person-*`, `place-*`, `none` and any unknown value refuse the read, because such a session carries a narrowed token on purpose.
- **Port:** the port in use equals the `port` in the config of the agent home the script is installed in. There is no default and no other port.
- **Installed home:** the resolver and that config come from the script's installed home (`<home>/.instar/scripts` or `<home>/.claude/scripts`), never from the caller's working directory.

Every script also turns tracing off at entry. The installed-home binding covers the vault lookup only: Slack and app still read their legacy defaults (port, projectName) from the working directory, as before.

**App reply.** `app-reply.sh` gets the same fallback. Its auth, bind and origin credentials go to curl on stdin; Slack's bind and origin credentials do too. The Telegram advisory preflight now also refreshes the token once, on curl success plus HTTP 403 plus the exact body, so no advisory is skipped.

**Provenance.** The Telegram, Slack and app templates are byte-equal to the copies installed live on one machine after Identity's review (sha256 `91506e4e…`, `fff0ebda…`, `4cd87676…`). Their pre-install bases equal main's templates, which are listed as prior shipped. That includes app `c12c2d46…`, added to `PRIOR_SHIPPED_APP_RELAY_SHA256`.

**Installed copies (eight, including the two app copies).** Each is refreshed through its existing update path:
- **Telegram, SHA-based, two copies** (`.claude/scripts` and `.instar/scripts`). The current main template SHA, `72395d8e…`, is added to `TELEGRAM_REPLY_PRIOR_SHIPPED_SHAS`, so a verbatim prior install is backed up and replaced. `TemplatesDriftVerifier` reads the same set.
- **Slack, SHA-based, two copies** (`SlackReplyRelayInstaller`). The current main template SHA, `f26a01fd…`, is added to `PRIOR_SHIPPED_SLACK_RELAY_SHA256`.
- **WhatsApp, marker-based.** The `featureMarker` becomes `whatsapp-reply-feature: vault-fallback`, a new line in the template.
- **iMessage, marker-based.** The `currentMarker` becomes `imessage-reply-feature: vault-fallback`, a new line in the template.

A hand-edited copy is left alone, as each path already does.

## Decision points touched

| Decision | Classification | Basis |
|---|---|---|
| Retry the send with the vault token | invariant | basis: irreversible-consequence; evidence: a second send after an unclear result can deliver the message twice, so a retry is allowed only after the middleware refusal that proves no handler ran (403 + exact body) |
| Do not read the vault for a credential-stripped launch (INSTAR_ORIGIN_OMITTED or blanked token) | invariant | basis: irreversible-consequence; evidence: SEC-107 strips the token on purpose; a vault read would hand those sessions full agent authority |
| Do not retry a scoped or guest credential with the agent token | invariant | basis: irreversible-consequence; evidence: retrying would give a narrower credential the agent's full authority |
| Vault before first send when the token is missing | invariant | basis: enumerable-domain; evidence: the token is either a non-empty string or absent or placeholder; no judgment involved |

## Multi-machine posture

machine-local-justification: physical-credential-locality. Each machine has its own vault and server token, so the script resolves against its own agent home's vault. There is no shared state.

## Tests

`tests/unit/reply-scripts-vault-fallback.test.ts` runs every case below against each of the four templates. Each run uses a stub server, a stub resolver that writes to fd 3, and a curl shim that logs curl's argv:
- valid env token: one request, and the resolver is not called;
- stale env token: exactly two requests, the second with the vault token, and the same delivery id where one is sent;
- vault token also refused: no third request;
- vault value equal to the refused one: one request;
- env unset with config placeholder: the vault is resolved before the single request;
- a plain config token: the resolver is not called;
- six other refusal bodies and statuses: one request each, and the resolver is not called;
- `pak_`, `dst_` and `mps_` tokens: never widened;
- credential-stripped launch, blanked token, or marker with a stale token: the vault is never read;
- resolver fails or is absent: the refusal stands.

Every run also asserts that neither the vault value nor the env token appears in output or in curl's argv. The same cases passed as a shell-level harness against all four templates: 20 of 20 each. The unchanged main templates fail it, 5 failures for Telegram and 18 each for Slack, WhatsApp and iMessage. The iMessage migrator fixture in `secret-externalization-survivability-migrator.test.ts` gains the new marker line.

## Frontloaded Decisions

- The retry trigger is the exact middleware body, not the status code alone (several distinct 401 and 403 refusals exist).
- The retry happens at most once per call, and the vault is resolved at most once per script run.
- The Telegram preflight stays fail-open and refreshes the token once on the exact stale refusal.
- Identity (reader) chose to apply the scope, port and installed-home rules to WhatsApp and iMessage as well.
- The scoped-prefix list is `pak_`, `dst_` and `mps_`, taken from the auth middleware.

## Open questions

*(none)*
