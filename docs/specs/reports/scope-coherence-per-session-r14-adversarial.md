# Round 14: adversarial review of scope-coherence-per-session (convergence check)

**Verdict: CLEAN** (no design findings; one precision finding)

Grounded against origin/main source in this checkout.

## Round-13 finding

| Round 13 | Status |
|---|---|
| P1, the summary shape in two places | Resolved. The full shape is written once in item 7: `version`, `scope`, `resolver`, `truncated`, `counters`, `sessions`. |
| New: per-session GET contract; creation only on the first depth increase; pool merge keyed by the authenticated contacted peer, ignoring ids in the body; resolver failures shown as unknown; rmdir only on an empty listing | Sound. Keying the merge by the authenticated contacted peer closes the last provenance gap on this lens, since a peer can't claim another machine's id in its body. The per-session GET leaves out `sessionDocsRead` and every path. |

## Adversarial lens

Poisoning, self-reinforcing loops, stale state, authority, flooding, kind gaming, provenance and degradation: none has a design-level gap. Every destructive path needs positive evidence: an own-directory name match after `lstat`, or a revoked registry entry read from a registry that loaded cleanly. Every failure resolves toward a later nudge or toward "unknown", never toward a false nudge or a false zero.

## New finding

**P1 (PRECISION): a read before the first edit is lost from the block reason (item 1).**
- No file exists before the first depth increase, so a design-document read before the first edit writes nothing. Its path is never added to `sessionDocsRead`.
- If that session later reaches the threshold, the checkpoint's reason says "No design docs, specs, or proposals have been read this session" (the existing text in `getScopeCoherenceCheckpointHook()`). That is false in exactly the case of a session that read its plan first.
- The count is unaffected, because there was nothing to lower.
- Resolution (either):
  - (a) Reword the reason to "since your first edit".
  - (b) Let a pre-edit read create the file with depth 0 and the path recorded. That costs one file per reading session, which is still bounded by the cap.
