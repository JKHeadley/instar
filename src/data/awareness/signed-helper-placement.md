---
title: Helpers placed on another machine over the signed link
---
Signed helper placement has two separate switches, both off by default: `multiMachine.placement.signedPlacement.send.enabled` (this machine sends placed helpers to another of my machines over the signed link) and `multiMachine.placement.signedPlacement.receive.enabled` (this machine starts helpers another of my machines asks for). A receiving machine also lists, in `receive.allowedOrigins` and `receive.allowedWorkWeights`, exactly which of my machines it accepts helpers from and which work weights; empty lists accept nothing. My machines keep separate API tokens, so the older token-carrying hand-off was refused by a machine with a different token, and that machine then dropped out of every placement decision.

What changes while sending is on:
- A helper placed by `"placement": "auto"` on `POST /sessions/spawn`, or by `POST /pool/heavy-work/spawn`, travels as a signed machine-to-machine command, never with this machine's API token.
- Only a machine that advertises it receives placed helpers (receiving on, with at least one origin and weight listed) can be chosen. One that does not shows `no-signed-placement` in `GET /pool/placement/preview`; nothing is ever sent with the token instead.
- A refused token on some other read no longer hides a machine that accepts signed placement.
- A started answer carries `placedVia: "signed"`. The receiving machine applies its own usual checks (its origin and weight lists, session cap, load and memory admission, framework sign-in).
- A refusal from the other machine is answered `409 placementOutcome: "refused"` and the helper is NOT started here instead: the other machine's answer is not signed, so it never authorizes a local start. Only "no address known, nothing was sent" starts it here.
- A lost answer is asked again under the same request id, so the other machine answers what it already did and never starts a second copy. `202 placementOutcome: "unconfirmed"` still means: do not start the work again under a new name.

Off (the default), placement behaves exactly as before. Check what each machine advertises with `curl -H "Authorization: Bearer $AUTH" "http://localhost:{{port}}/pool/placement/preview?workWeight=standard"`.
