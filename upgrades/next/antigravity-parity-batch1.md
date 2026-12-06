# Upgrade Guide — vNEXT

<!-- bump: patch -->

## What Changed

Five places that only knew Claude Code's or Codex's shape now handle Antigravity, found by a parity scan of every file that names Codex but not Antigravity:

- **Finished check:** a session's "finished" check (PresenceProxy) reads a framework's own idle screen when the framework declares one. The new optional `isPositivelyIdle` on the framework activity signal is set only for Antigravity. An Antigravity-primary agent's standby heartbeats now stop when the session is idle.
- **Doctor session:** the lifeline's Claude Code doctor session is no longer started for an agent whose settings leave Claude out (its enabled-frameworks list lacks `claude-code` and its resolved framework is not Claude Code). This also covers a Codex-only agent started without the `INSTAR_FRAMEWORK` flag, matching the guard's original intent.
- **Thread resume:** a threadline thread recorded on Antigravity, Pi or Grok no longer walks the Claude, Codex and Gemini transcript layouts, including the full Codex archive, before answering "not found".
- **Second-AI recipe:** the recipe no longer calls an Antigravity-, Grok-, Gemini- or Pi-primary agent's main door Claude. Both Claude and Codex are offered as a second door there, and either can be removed again by the recipe's undo.
- **Instruction file:** an Antigravity-only agent's sessions now get their instruction file, `AGENTS.md`, ensured at spawn, with the Telegram relay section. The shared `AGENTS.md` banner now lists Antigravity along with the other frameworks that read it.

## What to Tell Your User

If you run me on Antigravity, I now stop sending "still working" messages once an Antigravity session has actually finished. If Antigravity is the only AI I'm set up with, I no longer try to use Claude for my own self-repair step. Follow-up messages on conversations hosted in Antigravity no longer trigger a slow, pointless search.

## Summary of New Capabilities

Antigravity-primary agents get a correct finished check, no Claude self-repair session, a fast thread lookup, a correct second-AI recommendation and their instruction file.

## Evidence

tests/unit/antigravity-parity-batch1.test.ts covers the following:
- Antigravity idle versus busy, permission and half-typed panes, from the real TUI fixtures.
- Claude and Codex finished checks are unchanged, and only Antigravity declares an idle proof.
- Doctor refusal: allowed, refused, the resolved-Claude case, and the Codex env text kept word for word.
- No other framework's transcript probe runs for Antigravity, Pi or Grok threads, while undefined, Codex and Gemini still probe.
- mainDoor shapes.
- AGENTS.md is written with the relay section for an Antigravity-only agent.

Known limit: PresenceProxy reads the agent-wide framework, so a Claude-primary agent's Antigravity topic still uses Claude's patterns. Per-session framework is a tracked follow-up in the parity notes.
