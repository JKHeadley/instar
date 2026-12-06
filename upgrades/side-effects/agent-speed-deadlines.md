# Side effects of Agent-speed deadlines

**Change class:** correction — corrects: topic:141385#152682 — surface: agent estimates and deadline corrections in existing work records

This change supplies guidance through the generated instruction files. It adds no runtime decision point. The [Signal vs. Authority principle](../../docs/signal-vs-authority.md) continues to apply to any future check.

- **Over-block and under-block.** The entry rejects no operation. It tells agents what to check and record, and leaves deadline judgment with the agent.
- **Placement and interactions.** The template and identity renderer use one section. The update path appends it once to old files and leaves existing sections in place. Existing trackers remain the places to update commitments.
- **External surfaces.** The agent may make a better estimate or correct one it already gave. The change adds no automatic user message or service call.
- **Multi-machine posture.** Every updated machine reads the same bundled text. The section creates no machine-local record.
- **Rollback.** Revert the template and migrator changes. For existing full and non-Claude files, remove the exact generated section if it is still present.

## December 6 correction

The legacy Claude migration attempts an append. If an unfinished Markdown block would hide the appended heading, it leaves deadline insertion for a later update. This preserves the existing prefix and lets the current awareness validator report the malformed document. The non-Claude renderer and shadow migration retain their existing fallback. Shortening the shared guidance reclaims 295 characters in the always-loaded text without reducing the 2,000-character floor. It retains the evidence check, immediate authorized work, real waits, check-in time, and recording and correction of late estimates.

The change affects generated or migrated instruction text. It adds no network calls, write locations, approvals, or policy authority. The existing updater owns the write. To revert this correction, revert the follow-up commit before it ships.

## Second-pass review

**Reviewer:** Design Standards (echo-design-standards)

**Disposition:** Concurred on patch `9f0cc9f5397363f87928b24b6b2149ac5f3984b815c90d6c9bf0eed9666178a8` applied to `dbf202147a27bbf91dcf0e092a7ac1410a5b7964`, message `1a2a4660-85c1-4efb-b5b3-5f580ee33f42`. The reviewer confirmed the legacy prefix and retained shadow behavior. The 2,000-character headroom check and 20 targeted assertions passed in the review checkout, including CRLF, malformed Markdown, repair, and repeat migration controls.
