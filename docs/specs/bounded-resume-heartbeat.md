---
title: "Bounded resume heartbeat and slow filesystem diagnostics"
slug: "bounded-resume-heartbeat"
author: "Increasing Throughput"
---

# Bounded resume heartbeat and slow filesystem diagnostics

## Problem

An M5 native sample showed the event loop in a timer callback calling synchronous filesystem access. The JavaScript caller and pathname were unavailable. The resume heartbeat is a confirmed active timer that checks transcript paths outside the agent root. Make this path safe while improving attribution for synchronous filesystem work that remains.

## Design

Preserve the framework-specific lookup from the earlier [resume heartbeat scan repair](resume-heartbeat-codex-walk.eli16.md), which stopped Claude checks from falling through into a Codex archive scan.

Use the existing slow-call journal for timed filesystem operations in the resume heartbeat, host registry heartbeat, session monitor and message-store housekeeping. Record individual synchronous existence and stat calls that exceed 250 milliseconds. Include the callback, operation, elapsed time, path category and at most the last two safe path segments. Redact unknown or sensitive segments. Never capture file contents or complete paths. Use the current journal's retention, asynchronous append, diagnostic failure isolation and privacy projection. Carry through result values and errors from the measured call. The asynchronous heartbeat replaces the transcript calls on its own path, so remaining instrumentation measures synchronous calls where they actually execute.

Resolve resume-heartbeat transcript presence asynchronously with a short deadline. Keep a small process-wide budget on outstanding lookups, counting each underlying operation until it settles. A repeated check of a path already in flight must avoid starting another operation. A timed-out or failed lookup is unknown and preserves the mapping. Keep capacity for healthy checks when one lookup stalls and make progress fairly across eligible topics. Discard late completion, check that the binding and profile gate are still current before writing, and preserve a competing writer's newer mapping. Preserve framework-specific lookup and existing fallback order, including the Slack resume cache. The budget expires observational work and permits the event loop to keep answering. It does not claim to cancel a kernel operation.

Keep the host registry lock protocol in this change. Its heartbeat gets timing coverage. Changing its lock and write semantics requires a separately reviewed change if the evidence warrants it. When changing repeating timers, keep synchronous filesystem calls off paths outside the agent root.

## Decision points

The lookup claims presence only from a positive check. A timeout grants no write or expiry authority. The heartbeat cannot override the existing profile and binding gates. Telemetry grants no restart, access or mutation authority. The 250 ms threshold selects rows and follows the incident instruction. The lookup deadline bounds the observer's wait within the existing one-minute cadence. The outstanding-operation budget limits resource use even when the kernel fails to return. On saturation, leave mappings intact and retry only when existing work settles.

## Multi-machine posture

Resume mapping ownership, persistence and handoff continue through the existing per-agent mechanisms. The local observation concerns the serving process and filesystem on that machine.
machine-local-justification: hardware-bound-resource

## Verification

Exercise a stalled lookup, a successful positive lookup, absence, expiry without a write, a concurrent map update, and profile or binding changes. Verify ordinary heartbeat observation remains idempotent and that a late result cannot mutate state. Test the timing boundary, path redaction, filesystem exception propagation and existing journal compatibility. Check a healthy topic can update and trigger pruning without removing a timed-out active topic. Verify the existing fleet capture consumes the new metadata fields without logging additional path data. Check the real boot wiring calls the bounded path. Use the normal exact-head screen and independent review before the hooked commit.
