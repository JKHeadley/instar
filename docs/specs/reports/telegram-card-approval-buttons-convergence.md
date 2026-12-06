# Convergence Report — Approval cards reach the owner's Telegram chat with a one-tap link to the card

## Cross-model review: codex-cli:gpt-6.2-astra (RAN, 10 rounds)

Internal Claude reviewers (security, adversarial, integration and multi-machine, decision-completeness, lessons-aware, and code-grounded convergence checks) ran alongside an external Codex pass every round. Gemini was not available on this host.

## ELI10 Overview

When the agent needs Justin to decide something, the card waits in the app. Today he only learns about it if he opens the app. This change sends one short Telegram message per waiting approval card, with a link that opens exactly that card in the app, where he approves with Face ID as before. Telegram never approves anything; its buttons are links.

Review mostly hardened delivery across machines: only the lease holder sends, an "already sent" record is shared across machines so a handoff does not resend, and every edge (a failed record save, a late record from a peer, an expired record) has a defined outcome. A notice is sent only when the link works, so Justin never gets a message whose button fails.

## Original vs Converged

- **Originally** the sent-record lived inside the Work Board card stream. **Now** it is its own replicated record kind (`work-board-notice`), low impact tier, read with the shared reader and indexed by the notice module.
- **Originally** a notice could go out without links. **Now** nothing is sent until links work, so every notice carries both links.
- **Originally** a failed record save was undefined. **Now** the accepted message is held as a pending record, counted toward the hourly limit, and never resent.
- **Originally** the run ended at message arrival. **Now** that is the server milestone; the parent outcome closes only when build 150 opens the matching card on Justin's phone.
- PR 3788 (the link grammar) is adopted under the Chief of Staff's order, keeping its author credit.

## Iteration Summary

| Round | Who flagged | Design findings | Spec changes |
|---|---|---|---|
| 1-6 | internal panel + Codex | selection, hook, lease-only sending, receipts, pace, text bound | receipts moved to their own kind; dispatcher queue; pace and summary |
| 7 | Codex | 3 | receipt-failure path, summary payload, phone milestone |
| 8 | Codex + internal | 4 | links-off sends nothing; pending receipts counted; full field set; tier low |
| 9 | Codex + internal | 3 | late peer receipts read before send; expiry renewal; per-field text budgets |
| 10 | Codex | 3 | quiet-window timer; hourly recount from readAll; expiry accepted as a reminder |
| Standards-Conformance Gate | unavailable: the route refuses specs outside the agent home's specs folder ("specPath escapes specsDir"); this spec lives in its worktree | n/a | recorded honestly |

Rounds used: 10 against a Tier 2 cap of 6. The rounds past the cap each raised narrower design points (accounting and timing edges), all fixed in the spec; none was about safety, security or data loss, since the notice carries no authority.

## Experience fit

Justin's stated outcome (Chief of Staff order 8b05c882, his 2 December words that Telegram stays foundational): every approval card reaches his Telegram chat with one tap to the card. The ordinary journey is: a message arrives, he taps **Open this card**, the app opens on that card, he approves with Face ID. No repeat asks: one notice per card version, at most six an hour, the rest in one hourly line. Limit: on builds 147 and 148 the card link shows an invalid-link screen, so the page also carries **Open the app** until build 150.

## Left behind

- Duplicates remain possible on a crash between Telegram's acceptance and the record save (at-least-once; documented).
- A card held more than 90 days and released unchanged, or a dispatcher outage over 30 days, can be noticed once more (accepted as a reminder).
- Two holders racing can both send one hourly summary line before either record lands (documented).

## Convergence verdict

Converged at round 10: every design finding is fixed in the spec, the internal convergence check found the code references correct, and the remaining items above are accepted with reasons.

related-work-review-sha256: c965fb7816fd4a1771bdb68c76ab17f14e7a877d65e3d17bc9b359e677764ea5
