---
title: Self-Healing Remediator
description: Tier-1 orchestrator that detects, diagnoses, and resolves known failure patterns automatically.
---

The Self-Healing Remediator (v2) is the subsystem meant to close detected failure patterns automatically. When a subsystem reports a degradation, the remediator looks for a matching runbook, executes it with verification, and records the outcome. It is **off by default**: set `remediator.enabled: true` in the config to turn it on. While it is off, the existing alert path and built-in healers keep working.

Spec: `docs/specs/SELF-HEALING-REMEDIATOR-V2-SPEC.md`.

## Components

- **`Remediator`** — the Tier-1 orchestrator. Receives degradation signals, matches them against runbooks, executes the chosen runbook, verifies the result, and emits an outcome.
- **`RemediatorBootstrap`** — when the remediator is enabled, builds its parts at server start, registers the runbooks, and connects it to the degradation reporter. If no secret backend is available it stays disabled.
- **`RemediationContext`** — a signed, time-limited permission token for one attempt (attempt id, runbook id, lock, deadline and abort signal). A surface can verify it before acting.
- **`IntentJournal`** — an append-only log, written before a runbook runs, of what the attempt intends to do.
- **`MachineLock`** — a per-machine lock so the same runbook does not run twice at once for the same failure. It does not coordinate between machines.
- **`RemediationKeyVault`** — derives the keys that sign the remediator's own tokens, locks and audit appends.
- **`TrustElevationSource`** — decides which runbook lifecycle changes (for example registered to live, or quarantined back to live) are allowed.

## Runbooks

Each runbook lives under `src/remediation/runbooks/`. A runbook is a structured procedure: check preconditions, take action, verify the outcome, and record a failure if verification fails. Runbooks declare which error codes and sources they handle, their blast radius, reversibility and expected run time.

Runbooks marked `__proposalDerivedFrom = '<proposalId>'` track back to an evolution proposal that argued for adding them. The pre-commit gate (per spec §A11/§A22/§A32) verifies that the proposal file exists and that the producing agent id matches it, and checks the signature when the public key is available.

## Trust elevation

Moving a runbook up its lifecycle needs more trust than moving it down. Quarantining a live runbook is always allowed. Making a registered runbook live needs the `collaborative` autonomy profile and a dry-run history; bringing one back from quarantine needs that profile plus a countersigned approval (two channels for essential runbooks). Registering, deprecating and removing runbooks happen only through source changes.

## Audit channel

The audit writer (`src/remediation/audit/`) appends remediation attempts to `remediation/audit-projection-<machineId>.jsonl` under the state directory, after checking each append's audit token; rejected appends go to `audit-rejected.jsonl`. There is no dashboard view or API for this log. The `/remediation/proposals` routes list, show and dismiss runbook proposals.

## How it differs from sentinels

Sentinels and subsystems detect; the remediator resolves. They report a degradation, and the remediator's job is to do something about it. The two-layer split keeps detection lightweight and remediation focused — and lets a new sentinel be wired in without the remediator needing to know about it (it just consumes the degradation stream).

## Status of v2

The v2 spec is partly implemented. Runbook files exist for native module mismatch, message delivery failure, supervisor preflight and database corruption; only the first two are registered at startup. The proposal check in the pre-commit gate applies only to runbooks derived from a proposal.
