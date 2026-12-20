# Signed Local History Intake

**Version / slug:** group-signed-local-history-intake

**Date:** 2026-12-20

**Change class:** capability — ladder: not applicable: the standalone signed intake router has no runtime service or flag

## Scope

This change adds an intake router and owner phone rules. It also updates the route inventory and the specification. The router has no default service and the server does not mount it. People cannot start an import through this change alone.

## Decision points

Only a current owner phone may supply a signed request. The router checks request size, format and identity before dispatch. The [individual review](signed-local-history-intake.md) describes the boundaries of this permission.

## Over-block

If a dispatcher fails to finish cleanup after a disconnect, another exchange can remain blocked. The service must honor cancellation and complete disposal before accepting new work.

## Under-block

The owner signature covers the request bytes. A future service must still validate the import channel and decide whether to write history. The route rules grant no permission to skip those checks.

## Interactions

The new rules affect the shared mobile route inventory. The router should be mounted only before general request parsing, with a service that holds the exchange until transport and cleanup both finish. The integration test exercises this arrangement and the default behavior without a service.

## Rollback

Revert the unmounted router, owner phone rules and their inventory tests together. This change writes no history and requires no data migration.

## Class-Closure Declaration

The unbounded-self-action class does not apply. The router processes one incoming request at a time and initiates no retries. Without a service it cannot dispatch an import.

## Second-pass review

**Reviewer:** Ladder Operations

The reviewer checked the owner phone admission rules, unavailable service and cleanup limits. The reviewer also checked the updated pilot and rollout scope and the six-path related work search.
