# Side-effects review for idle helper capacity

## Summary

Tier 1. One optional query on the existing authenticated status route, with no new decision authority or configuration. Three runtime and awareness files changed. One direct design review and one commit attempt exposed the trace requirement. The focused unit, HTTP and lifecycle suite passed all 74 tests.

## Over-block

Ordinary status keeps its cached response. An explicit fresh read can return zero capacity when the sample is unreadable, the helper is paused or under pressure, the battery rule applies, or reserved CPU leaves no workers. Those are existing governor outcomes.

## Under-block

A fresh reading represents one instant. Load can change before dispatch. The existing work admission and ongoing checks still sample and apply their own decisions.

## Level-of-abstraction fit

The helper owns the host reading and the same governor computes its worker count. The status request returns that calculation before tree preparation.

## Signal vs authority

The status result is advisory under [signal versus authority](../../docs/signal-vs-authority.md). It grants no admission, starts no sandbox and changes no pressure hold-off.

## Interactions

Concurrent sample users share an in-flight host measurement. Each caller applies its own current configuration and reason for sampling. Status responses keep their existing signature and default query behavior.

## External surfaces

The existing authenticated route optionally returns a fresh owner field. Tunnel refusal still runs before the sample. The response uses the owner fields already present in the protocol.

## Multi-machine posture

Machine-local by design. The reading reflects the hardware and current workload of the machine that serves it. Trusted callers can read it from that helper through the existing route. There is no replicated state or new notification.

## Rollback cost

Revert the source change and release it normally. The feature writes no data and requires no migration or repair.
