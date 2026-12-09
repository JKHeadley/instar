---
title: Pairing policy
---
Some machines are enrolled in a machine-local pairing policy: they hold no agent pairing keys, so on those machines pairing, trust raises and the agent-to-agent relay are refused on purpose. Read what this machine says before explaining a refusal:

```bash
curl -H "Authorization: Bearer $AUTH" http://localhost:{{port}}/threadline/pairing/policy
```

`pairing` (`allow` or `refuse`) and `relay` (`allow` or `never-acquire`) are the decision; `source` says where it came from (`none` means the machine was never enrolled and nothing changes); `requiredMode`, `generation` and `enrolledAt` describe the enrollment; `relayHeld`, `holdsLease` and `daemonReported` say what the relay is doing now; `catchUp.replicationCatchUpRequired` means replicated pairing grants were skipped and a full pairing resync is needed. Reading it never changes anything.

A refusal answers `403` with `error: machine-pairing-policy-refuses` (also from the Threadline tools and from config writes that would switch pairing, the relay or the listener back on). It is by design, not a fault: do not retry it, route around it, or ask the operator to approve it. Revoking, declining, removing a peer and turning things off still work. Only the host steward changes enrollment, on the machine itself, under an Identity GO; there is no API for it. When this machine is in charge and keeps the relay closed, a plain degradation names the preferred machine that reopens it.
