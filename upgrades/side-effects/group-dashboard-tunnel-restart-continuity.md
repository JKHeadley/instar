# Dashboard Access During Restarts

**Version / slug:** group-dashboard-tunnel-restart-continuity

**Date:** 2026-12-19

**Change class:** capability — ladder: not applicable: the standalone dashboard connector requires a separate supervisor and explicit configuration and leaves the running service unchanged

## Scope

This group contains one change. Its [individual review](dashboard-tunnel-restart-continuity.md) describes the implementation and operational limits.

## Decision points

A separate connector can keep the dashboard address available through an app restart. Each request uses a new local connection. The app still decides access. A live upstream reset returns a gateway error without replaying the request.

## Review and tests

Ladder Operations approved the app connection repair. The Mini passed all 387 unit and two integration checks on abafd63d.

## Rollback

The connector is off by default. A configured host can restore its previous origin and connector together.

## Class-Closure Declaration

One explicit start serves incoming requests. The connector does not restart itself or refresh pages.

## Second-pass review

**Reviewer:** Ladder Operations

Ladder Operations independently reviewed the dashboard ingress repair and the handling of resets during restart and concurred.
