<!-- bump: patch -->

## What Changed

The verifier now identifies when macOS has deferred a background job because the login session starts jobs only on demand.

## What to Tell Your User

If macOS prevents the launch tests from starting, the verifier reports the host limitation and marks the affected cases as skipped. Other startup failures still fail the tests.

## Summary of New Capabilities

Two macOS tests distinguish a deferred launch from an ordinary missing process ID.

## Evidence

Tests simulate readable, missing, malformed and conflicting macOS state. The real launch tests still run on eligible Macs.
