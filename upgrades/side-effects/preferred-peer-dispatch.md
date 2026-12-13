# Review of the preferred-peer dispatch offer

**Reviewer:** Scaling, non-author, CONCUR on 224efb06 for Mini screening. The source and test delta is unchanged on the Group C composition.
**Change class:** capability — ladder: dark: monitoring.localVerify.routineMainDispatch.enabled

The existing default-off routine main dispatch switch can nominate a configured peer for a single two-second offer of a ready ordinary change. The existing peer checks and exclusive remote reservation still apply. The Studio's own nominated group remains local-first.

- Over-block. Stacks, resumes and changes needing a base refresh proceed through ordinary dispatch. A concurrent dispatch can end the optional grace early.
- Under-block. The two-second limit bounds the optional local wait. An already-sent peer attempt retains the existing exclusive reservation until ordinary resolution.
- Authority. Placement reads live config and uses the existing dispatch and lease checks. It grants no merge evidence. See docs/signal-vs-authority.md.
- Interactions. The Group C fallback, existing grace and the snapshot-flush dispatch path retain their original behavior. Existing base refresh and in-flight exclusion are rechecked before a peer reservation.
- External surfaces. An audit event names the peer, change and offer expiry. No peer protocol or persisted state changes.
- Multi-machine posture. The current coordinator offers the work to a configured peer. Peers accept through the same request and evidence boundaries as before.
- Rollback. Turning the existing setting off removes the preference at the next decision. A revert on a regular verifier install removes the implementation.
