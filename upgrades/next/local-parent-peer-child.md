<!-- bump: patch -->

## What Changed

The verifier can let a preferred peer test one dependent change while the coordinator tests its parent. The option starts off.

## What to Tell Your User

If the coordinator is already testing a change, another machine can start checking its dependent sooner. A passing result still needs confirmation after the parent lands.

## Summary of New Capabilities

With routine dispatch enabled, an operator can opt in through `allowPeerStackOnLocal` and a configured preferred peer. Groups need support for publishing stacked changes before this saves time.

## Evidence

The Mini passed 272 unit, nine integration and eight lifecycle checks on revision 57fe0902. They cover the exact running parent, cancellation, replacement, a second dependent and which machine contributes idle time.
