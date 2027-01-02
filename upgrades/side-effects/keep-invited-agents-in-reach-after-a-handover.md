# Your agent can keep messaging an invited agent after a computer takes over: side effects

**Change class:** correction — corrects: observed: the computer taking over messaging needed the verified invitation destination — surface: outgoing Threadline messages

Tier 1. Runtime file: src/commands/server.ts, src/core/MeshRpc.ts, src/threadline/AgentTrustManager.ts, src/threadline/InvitePins.ts, src/threadline/ThreadlineBootstrap.ts, src/threadline/ThreadlineEndpoints.ts, src/threadline/encryptToPinned.ts, src/threadline/pairingReplicationWiring.ts. Test file: tests/e2e/threadline-verified-pairing-alive.test.ts, tests/integration/mesh-rpc-route.test.ts, tests/unit/peer-presence-wiring.test.ts, tests/unit/threadline/pairing-replication-merge.test.ts, tests/unit/working-set-ownerof-wiring.test.ts.

- **Harm removed.** When another computer takes over messaging, it needs the same verified destination for an invited agent.
- **Smallest change.** Let eligible computers of the same agent exchange the public key from a verified invitation and its withdrawal. The latest decision about an agent counts on every computer. Use the key only for outgoing ordinary messages.
- **Left out on purpose.** Sharing trust remains a separate choice. Local pairing rules and the existing sending mode stay in force. A withdrawal made while the computers cannot reach each other is known only when contact resumes. Times are compared as recorded, so a wrong clock can put two decisions in the wrong order.
- **Over-block and under-block.** The existing sending mode determines how a known withdrawal or conflict affects delivery. A missing record alone leaves ordinary routing available. So does a pairing by words alone, also after it was removed.
- **Failure.** The computer keeps decisions separately from saved keys. If both writes fail, or the process ends between the failed write and the fallback write, a restart can lose the change. A damaged record can keep the health report at degraded until the next restart.
- **Does the server wait?** A withdrawal made while the computers cannot reach each other is known only when contact resumes. Ordinary updates do not wait for the key transfer.
- **Layer and authority.** Only eligible active computers of the same agent exchange these records. The invitation comes from the computer that verified it. The record grants no permissions or credential access. See docs/signal-vs-authority.md.
- **Multi-machine posture.** A standby without a local trust list can sign a reply that leaves an existing copy in place. That reply cannot restore a discarded copy. A fresh exchange can restore coverage.
- **External surfaces.** Authenticated Threadline health reports the state and counts for known, missing and withdrawn invitations. No new setting or notice is added.
- **Rollback.** Revert the change. Older versions ignore the two saved files and use ordinary routing again. No stored pairing is changed.
- LIVE: on with the installation. Existing machine policy, explicit opt-outs and the selected sending mode still apply.

## Seen before

- **Searched:** Verified pairing, ordinary message delivery and machine policy.
- **Found:** The existing pairing exchange can carry trust when enabled.
- **Difference:** The outgoing key has a separate record and leaves that choice alone.

## Constitution check

One run on 1 January 2027 at 08:19 Pacific on the text of this record: 113 standards, four possible findings.

1. Cross-Machine Coherence Under Degraded Conditions: correct as a limit. Times are compared as recorded and a wrong clock can put two decisions in the wrong order. The existing inheritance of pairings compares the same times. A changed key never depends on a time: it always refuses.
2. Nothing that mattered is silently lost: a failed save is kept in memory, tried again at the next exchange and shown as degraded in the health report. Only two failed saves followed by a restart can lose a change, and the computer that made the decision sends it again at the next contact.
3. Judgment Within Floors: two decisions with exactly the same time count as a withdrawal only if one of them IS a withdrawal. Two confirmations with the same time both stand.
4. Testing Integrity: not claimed. The cases change the holder with the real trust records and real signatures, but they do not elect a new holder. The end-to-end case checks the health report on a running server.

## Framework generality

Threadline handles the exchange independently of the agent framework.
