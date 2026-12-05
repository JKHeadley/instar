# Upgrade Guide — vNEXT

<!-- bump: patch -->

## What Changed

Threadline's session helper reads trust and sends trust changes through its agent server.

## What to Tell Your User

Threadline shows the trust settings the agent server uses. If the server cannot answer, the helper says that trust is unavailable.

## Summary of New Capabilities

Trust tools use the existing authenticated local server route.

## Evidence

Focused tests cover two separate helpers observing the same trust state and the real session helper on IPv4 and IPv6 loopback.
