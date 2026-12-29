---
title: Account Follow-Me
description: Use your own subscription accounts on each of your machines, each with its own sign-in.
---

Run one agent across several machines and have your subscription account work on every one of them — **each machine gets its own sign-in through the provider's own page**. No Claude OAuth token is ever copied between machines (Anthropic says developers may not collect, store or intermediate Claude login credentials); instead each machine holds its own grant, exactly like logging the same account into a second laptop yourself.

This is **WS5.2 Account Follow-Me**. It ships dark on the fleet (live on a development agent for dogfooding) behind `multiMachine.accountFollowMe`. The security design lives in `docs/specs/ws52-account-follow-me-security.md`.

## What the providers' terms say about several accounts

You can sign in to the unmodified Claude Code application with your own paid Claude subscription. If you plan to add a second account with the same provider, read the following points first. This guide explains our reading of the terms. It does not provide legal advice or guarantee that a provider accepts a particular setup.

- **Claude Code limits assume ordinary use by one person.** Anthropic describes its advertised limits for individual paid plans this way. Its consumer terms restrict automated access to use through an Anthropic API key or with explicit permission.
- **Going around limits is not allowed.** OpenAI's terms forbid circumventing rate limits or restrictions. Using several accounts to keep working after one is full may count as that.
- **An account belongs to one person.** Both providers forbid sharing a login or making the account available to someone else. Add only accounts that are yours.
- **A provider can suspend or close an account.** If Anthropic believes you broke its terms, it can end your access without notice. Its terms say you lose the right to a subscription refund if it ends access for a violation.

Read the original policies in the [Claude Code legal page](https://code.claude.com/docs/en/legal-and-compliance), the [Anthropic consumer terms](https://www.anthropic.com/legal/consumer-terms) and the [OpenAI terms of use](https://openai.com/policies/terms-of-use/).

## What replicates (and what never does)

Only a **redacted, credential-free metadata projection** of each subscription account crosses machines — id, nickname, email, provider, framework, status, quota — so a peer machine knows an account's depth and quota *without holding its login*. The login location (`configHome`) and every credential field are stripped. This projection is the `subscription-account-meta` replicated journal kind, implemented in `SubscriptionAccountMetaReplicatedStore`. The `SubscriptionAccountMetaReplicatedStore` schema is a strict allow-list: any unknown or credential-shaped field is rejected on both the send and receive ends.

## Memory stays with the agent

Logins carry tokens and quota, never the agent's data. When a session moves to another login, its Claude Code auto-memory comes with it, because every login's memory folder is a link to the agent's own `.instar/agent-memory/` (`AgentOwnedMemory`; see [Agent-owned memory](/features/agent-owned-memory/)).

## The security primitives

Account Follow-Me is built on a set of hardened primitives, each proven before any live credential path exists:

- **`AccountCredentialShare`** — the dedicated `account-credential-share` mesh verb and its RBAC-gated handler. **Written, not connected yet:** no login is sent over it today. `AccountCredentialShare` runs the authorization gate (recipient match → operator mandate → single-use grant) *before* any decryption, and is structurally separate from the general secret-sync path so a credential can never ride the looser channel.
- **`CrossMachineMandate`** — the asymmetric Ed25519 issuance signature that lets one machine prove an authorization came from *your* operator machine. `CrossMachineMandate` is required because the existing mandate authorship proof is a machine-local HMAC that a peer cannot verify.
- **`PairingEpochManager`** — de-pair key rotation. **Written, not connected yet:** no key is rotated when a machine is removed today. `PairingEpochManager` is meant to rotate a machine's X25519 key when it is removed, so that every credential ever sealed to it becomes undecryptable, and to anchor the rotation generation in durable, rollback-resistant storage.
- **`AccountFollowMeGrants`** — single-use grants plus a per-account, sum-of-leases spend ceiling. `AccountFollowMeGrants` keeps a shared account from being over-drawn across machines and re-derives outstanding spend safely across a lease-holder failover.

## Authorization

Account Follow-Me is **operator-rooted**: a peer machine can never enroll an account onto itself. Authorization flows from a single PIN-gated coordination mandate, carried across machines by the `CrossMachineMandate` signature and enforced at the `AccountCredentialShare` gate. The metadata projection (`SubscriptionAccountMetaReplicatedStore`) carries no authority — it is reference data only.

## Enrollment detection & consent (PR2)

When a machine has no account it can serve from (a "depth-zero" machine), the agent detects it and asks you to approve — it never enrolls on its own. The pieces:

- **`AccountFollowMeOrchestrator`** — the request-never-self-authorize rule. `AccountFollowMeOrchestrator` checks the operator mandate gate; with no mandate it surfaces a phone-first consent (a dashboard deep-link, never a CLI instruction) and does NOT proceed; only an explicit mandate `allow` lets it proceed.
- **`AccountFollowMeDetector`** — depth-zero detection. `AccountFollowMeDetector` decides which machines to offer an enrollment for, bounded by the per-account max-follow cap and one-offer-per-(account,target) (R7), so adding machines never multiplies traffic.
- **`AccountFollowMeService`** — the composition. `AccountFollowMeService.scanAndOffer()` runs detection and raises ONE aggregated consent (enrolling nothing); `AccountFollowMeService.onMandateDelivered()` verifies a delivered mandate before any action.
- **`AccountFollowMeEmailGate`** — the safety check. `AccountFollowMeEmailGate` validates a freshly-enrolled account's email against what you approved (S7); a surprise account is held for review, never auto-used.

These compose the depth adapter + the tolerant peer-views fetcher (which reuses the `?scope=pool` fan-out, carrying account metadata only — never a login). The scan surface is `POST /subscription-pool/follow-me/scan`, dark behind `multiMachine.accountFollowMe`.

## Remove an account or finish signing in

When Account Follow-Me is enabled and you remove an account from a machine, `AccountFollowMeRevocation` logs it out there and
removes it. A machine that no longer cooperates cannot be logged out from afar. Then it says so and tells
you to remove the login at the provider. `AccountFollowMeRevocationStore` keeps a removal
that is still open across a restart. `AccountFollowMeSpendSlice` defines how to divide a budget across computers. Instar does not yet use it to allocate spending.

A sign-in on another machine runs through these routes:

| What | Route |
|---|---|
| Start it | `POST /subscription-pool/follow-me/enroll/start` |
| Send the code | `POST /subscription-pool/follow-me/enroll/:id/submit-code`, or `POST /subscription-pool/follow-me/submit-code` |
| See whether it finished | `GET /subscription-pool/follow-me/enroll/:id/completion`, `GET /subscription-pool/follow-me/completion` |
| Finish it | `POST /subscription-pool/follow-me/enroll/:id/complete` |
| Cancel it | `POST /subscription-pool/follow-me/enroll/:id/cancel`, or `POST /subscription-pool/follow-me/cancel` |

## Status

PR1 ships the security primitives (`AccountCredentialShare`, `CrossMachineMandate`, `PairingEpochManager`, `AccountFollowMeGrants`) and the `SubscriptionAccountMetaReplicatedStore` metadata kind, with no live-credential code path. PR2 ships the enrollment detection→consent surface (`AccountFollowMeOrchestrator`, `AccountFollowMeDetector`, `AccountFollowMeService`, `AccountFollowMeEmailGate`). Subsequent rounds wire the per-machine enrollment completion + the router selection gate + revocation, then the live proof.
