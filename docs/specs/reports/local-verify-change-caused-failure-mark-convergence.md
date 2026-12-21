# Convergence Report — Local Verify: a failure classed as the change's own is not forgotten when the verifier changes

## Cross-model review: codex-cli:gpt-6.3-astra

One external read ran in round 1 through the agent's own Codex sign-in (model gpt-6.3-astra), read-only against live main cb740c7588. It raised 12 design findings, all answered in revisions 2 to 6.

## ELI10 Overview

When a change fails its full test run because of its own code, the test line should not run that same version again. Today the line remembers the failure only on the machine that ran it, and only until the verifier is updated. On 20 December the same failing version ran twice, 37 minutes of test time each.

This change writes the failure down where every machine can see it: one fixed comment on the pull request, written by the agent's own GitHub account. It holds the exact version that failed and a short fingerprint of the local evidence, and it names nobody. Every machine reads those comments before it admits, restores or starts that change. New code is a new version, so it is never blocked; there is no other way to lift a mark.

The comment is written only on changes the agent's own publisher opened. On anyone else's change, no comment is written, and the change is held by hand as it is today. The feature ships switched off.

## Original vs Converged

- **Carrier.** The first draft kept the mark in a small file on each machine. Review showed the file did not travel between machines and was lost at the moments it mattered (a new machine taking over, a verifier update). A commit status was considered next, but a status joins the change's check results and would turn it red for merging. The converged design uses one PR comment by the agent's account.
- **No clear.** Early drafts had a way to remove a mark. All sessions share one GitHub account, so a "clear" comment could not prove that an operator approved it. The converged design has no clear at all: new code is the only way past a mark. Deleting or editing the only valid comment would lift it; that is stated, and it is not a supported route.
- **Where the guard sits.** Round 1 found the first draft's local-start check in a peer-only code path. The converged guard sits at five points: restore, admission, the operator's front and release, the local selection and start, and peer hand-off.
- **Reads and fencing.** Reads count only when every page arrives and every matching comment has a readable author. An older read can never overwrite a newer read, a local write, or cross a lease change. A new lease holder reads every queued key before it selects any change.
- **A false claim removed.** An earlier draft said an unknown change could repeat at most once during an outage. That was wrong, and it was removed; an outage behaves exactly as today.
- **Visible writes limited (Chief of Staff, 20 Dec).** Comments only on the agent's own publisher's changes; one per change and version; no names or at-signs.
- **Write route (Operations, 20 Dec).** Writes are serialised per key, check every page first, treat an existing mark as success, and reconcile a lost answer by reading rather than posting again.

## Iteration Summary

| Iteration | Reviewers who flagged | Design findings | Left behind | Spec changes |
|-----------|-----------------------|-----------------|-------------|--------------|
| 1 | external (codex-cli), security, integration, decision-completeness | 37 | 0 | revisions 2 to 6: carrier, guard points, reads, fencing, outages |
| 2 | Ladder Operations (non-author), on revision 6 | 9 constraints | 0 | revision 8: opener id, serialisation, reconcile by read, unreadable author, read fencing, no event ordering, no supported clear |
| 3 | (converged: Operations PASS to build; Chief of Staff: no further rounds unless a mechanical harm is named) | 0 | 0 | revision 9 states the read points as built |

Standards-Conformance Gate: unavailable: not run in these rounds; the Chief of Staff's ruling of 20 Dec ended review after Operations' pass, and no further round was opened to run it.

Per-round model: the internal reviewers in round 1 ran on the authoring session's model, claude-opus-5-5.

Lenses not run as separate reviewers: scalability, adversarial and lessons-aware. Their questions were covered inside the four round-1 reads (the external read raised the hot-path and race findings) and Operations' review. This is disclosed so the approver can weigh it; the rounds ended on the Chief of Staff's ruling, in line with the operator's standing rule of one review round by one non-author.

## Proportion

Tier 2 (a rule on what the line admits, and a visible write on a shared code host). About 450 spec lines; 3 rounds used of a cap of 6.

## Left behind

*(none)*

## Full Findings Catalog

- Round 1, external (codex-cli): 12 design findings, including the local-start guard in a peer-only path, restore dropping adopted or reserved work, reads that could be partial, and the single-repeat claim. All resolved in revisions 2 to 6.
- Round 1, security: 9 design findings: the shared account's authority boundary, private detail in public text, forged clears, and authenticated writes. Resolved by the trust model, the no-clear rule and the fixed text.
- Round 1, integration: 9 design findings: the journal is machine-local, statuses join the check rollup, multi-machine posture, and the switch with its ladder entry. Resolved by the PR-comment carrier and section 6.
- Round 1, decision-completeness: 7 design findings: visible writes and the trust model needed the Chief of Staff's word before build. Resolved by Frontloaded Decisions 10 to 14 (Chief of Staff, 20 Dec).
- Round 2, Ladder Operations: 9 constraints. All placed in revision 8 (sections 2, 4 and Frontloaded Decisions 13 and 14).

## Edits after convergence

Ladder Operations' one build review (21 Dec) held the first build on three mechanical faults, each fixed in the code and the spec (revision 11) with a test:
- Reads: a seconds-old negative read could count across a foreign takeover. A queued entry now counts as read only when a read begun in the current lease epoch has finished; selection (local and peer) holds it until then, and a read that crossed a lease change is read again.
- Writes: an unclear post was followed by a second post after an empty read, which a late first post could turn into two comments. A key is now recorded on disk before its post and is never posted again by this machine; only a read that finds the mark clears it.
- Identity: the acting account was cached and not tied to the configured login. It is now read fresh, counts only when its login is `expectedGhLogin`, is checked again just before the post, and the posted comment's author must be that account.

Operations' read of that correction held it on two more write hazards, both fixed (revision 12), each with a test:
- The lease, the switch and stopping were checked before the last identity read, so a lease transfer during that read could still post. The post now pins one GitHub environment for the identity read and the POST, and those checks, with the pending record, run after its last await and immediately before the POST.
- Any error reading the pending record, or a damaged one, read as empty, so after a lost post and a restart a damaged record could allow a second post and be overwritten. Only a missing record starts empty; any other read error or shape refuses every write with an alert and a manual hold, and the record is left as it is.

## Convergence verdict

Converged at round 3. The last review found nothing that changes what gets built, and nothing is left behind. The spec is ready to approve and build.

related-work-review-sha256: c387f8d75432a89972b1224d1c400505fe651e43a74d19e0bb0eb3df0576bccd
