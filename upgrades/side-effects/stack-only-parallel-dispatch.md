# Review of stack-only parallel dispatch

**Change class:** capability — ladder: dark: monitoring.localVerify.routineMainDispatch.enabled

The change applies only while the existing dispatch policy is active. A second change needs an existing stack with the exact active base attempt, head and current main. Main checks bypass this guard. Queue selection and the existing final peer reservation both apply it.

- Over-block. An unknown head, a sending peer reservation, a local start still being prepared or an older stack with no attempt pin delays concurrency. Ordinary scheduling resumes when the conflicting reservation clears.
- Under-block. An unrelated external merge may still move main. The exact tested-tree rule remains authoritative at landing.
- Authority. A matching stack changes scheduling eligibility only. It uses the existing stack and merge proofs and grants no merge credit.
- Multi-machine behavior. Peer-to-peer change overlap is held under this policy. One exact stack may occupy the Studio and a peer, with the base on the peer and its dependent on the Studio. Attempt pins are process-local and cannot grant parallel placement after a restart.
- Rollback. Switch the existing live policy off or revert in a normal verifier update.

## Second-pass review

**Reviewer:** Scaling the Test Line (echo-scaling-the-test-line)

CONCUR on exact tree 67e1f036 at 10:46 Pacific, handoff 8d19fee2-7515-4c6f-9a8d-a9e25934aa72. Scaling verified that peer changes wait while a Studio change starts or runs, including the reverse-stack case. Studio dependents still require the exact accepted peer attempt against current main. Mini execution is pending.

## Companion review

The preferred-peer review is in `upgrades/side-effects/preferred-peer-dispatch.md` (SHA-256 `8842c9841b4c61600f054e2de0ff14bb0bc6e78a6b43da8032be60e39bf409fa`).
