---
framework: antigravity-cli
stall-coverage:
  - class: clean-turn-end
    status: declared-gap
    reason: 'unreviewed: no agy-tuned detector yet tells a cleanly idle agy session with work remaining from a finished one'
    issueRef: stallclass::clean-turn-end::antigravity-cli::gap
    closePath: pending-mint
    seededAt: '2026-12-01'
    liveness-surface: 'DEFECT until built: an idle agy session with work remaining reads the same as a finished one'
  - class: mid-turn-interrupt
    status: declared-gap
    reason: 'unreviewed: no detector for an agy session interrupted mid-turn by host or server death'
    issueRef: stallclass::mid-turn-interrupt::antigravity-cli::gap
    closePath: pending-mint
    seededAt: '2026-12-01'
    liveness-surface: 'DEFECT until built: the registry may show running over an interrupted agy session'
  - class: input-not-draining
    status: declared-gap
    reason: 'unreviewed: agy TUI prompt signatures are not yet probed; injection-wedge detection is claude-tuned'
    issueRef: stallclass::input-not-draining::antigravity-cli::gap
    closePath: pending-mint
    seededAt: '2026-12-01'
    liveness-surface: 'DEFECT until built: messages can sit undrained at an agy input box'
  - class: wedged-context
    status: declared-gap
    reason: 'unreviewed: how agy behaves on an oversized or cancelled turn is not yet characterized'
    issueRef: stallclass::wedged-context::antigravity-cli::gap
    closePath: pending-mint
    seededAt: '2026-12-01'
    liveness-surface: 'DEFECT until built: a fast-failing agy session may read as running'
  - class: policy-rejection-loop
    status: declared-gap
    reason: 'unreviewed: no detector for an agy session whose every reply is provider-rejected'
    issueRef: stallclass::policy-rejection-loop::antigravity-cli::gap
    closePath: pending-mint
    seededAt: '2026-12-01'
    liveness-surface: 'DEFECT until built: rejection loops surface nowhere'
  - class: quota-wall
    status: declared-gap
    reason: 'unreviewed: the 45-minute usage-page reader and admission.ts are being wired; until live there is no pre-wall detector for the Gemini group'
    issueRef: stallclass::quota-wall::antigravity-cli::gap
    closePath: pending-mint
    seededAt: '2026-12-01'
    liveness-surface: 'DEFECT until the reader is live: a walled agy session has no truthful standby state'
  - class: approval-prompt-wedge
    status: declared-gap
    reason: 'unreviewed: agy permission prompts are not yet probed, so PermissionPromptAutoResolver has no agy menu shape'
    issueRef: stallclass::approval-prompt-wedge::antigravity-cli::gap
    closePath: pending-mint
    seededAt: '2026-12-01'
    liveness-surface: 'DEFECT until built: an agy approval prompt can wedge a session silently'
  - class: context-window-wall
    status: declared-gap
    reason: 'unreviewed: whether agy walls or compacts in place is not yet observed'
    issueRef: stallclass::context-window-wall::antigravity-cli::gap
    closePath: pending-mint
    seededAt: '2026-12-01'
    liveness-surface: 'DEFECT until characterized: a context-walled agy session may have no honest surface'
  - class: in-flight-tool-hang
    status: declared-gap
    reason: 'unreviewed: no detector for a live agy turn blocked on a tool result that never returns'
    issueRef: stallclass::in-flight-tool-hang::antigravity-cli::gap
    closePath: pending-mint
    seededAt: '2026-12-01'
    liveness-surface: 'DEFECT until built: process-up checks read a hung agy turn as healthy'
---

# antigravity-cli — stall-coverage matrix

**Seeded rows for a newly added framework (2026-12-01).** `antigravity-cli`
(Google's Antigravity CLI, `agy`) joined `IntelligenceFramework` as the sixth
framework. Every class starts as an honest `declared-gap`: the interactive TUI
has not yet been probed for its working, idle and permission-prompt shapes, so
no detector can claim coverage yet.

Each row is `pending-mint` with a `seededAt` stamp and the word `unreviewed` in
its reason, so the calendar aging ratchet warns at 45 days and turns CI red at
60 days unless the row is reviewed (an `acceptanceRef`) or closed by a real
detector. The interactive-session probe (adapter `transport/agyInteractive.ts`,
`control/`) and the 45-minute quota reader are the expected close paths for
`input-not-draining`, `approval-prompt-wedge` and `quota-wall`.
