# An agent on Codex still knows who it is and what its operator asked for after its conversation was shortened: side effects

**Change class:** correction — corrects: observed: on 27 December 2026 agents on Codex received their start text with the middle cut out, so who they are, the sentences of their operator and the learned wishes were missing — surface: what an agent on Codex is given at a start and after a shortening of its conversation

Tier 1. Runtime file: src/core/PostUpdateMigrator.ts. Test file: tests/e2e/session-hooks-full-run-injections.test.ts.

- **Harm removed.** When an agent runs on Codex and its conversation gets long, Codex shortens it and then runs our start script again. The script gives out far more than Codex passes on, and Codex cuts the middle out. In the middle stand who the agent is, the sentences of its operator and the wishes it has learned. The agent goes on without them and may do again what it was asked not to do.
- **Smallest change.** The start text for Codex goes through the program that already fits it for Claude Code. That program now also knows how Codex counts, says who the agent is, and names a way to read the rest that Codex has.
- **Left out on purpose.** What Claude Code receives is the same byte for byte. Any other engine receives the whole text as before. The recovery script, the lists of wishes and the server are not touched.
- **Over-block and under-block.** Over-block: none; nothing is stopped. Under-block: a list of wishes longer than its room is shown in part, with the number of the missing ones.
- **Failure.** If the program for shortening is missing or stops with an error, the whole text is given out, as before this change. If the identity file cannot be read, that part is left out and the rest stands.
- **Does the server wait?** No.
- **Layer and authority.** None. It arranges a text the agent is given anyway. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each machine writes both files at its own update. The full text is saved in the private folder of the agent on the same machine, as for Claude Code, and goes away after seven days.
- **External surfaces.** What an agent on Codex reads at a start and after a shortening. No page and no message to a person changes.
- **Rollback.** Revert the commit; the next update writes the former script and program. No stored data changes.
- LIVE: on with the installation. Both files are written anew at every update, so agents that exist already receive it.

## Seen before

- **Searched:** the start script and the recovery script, the program that shortens their text, the list of hooks for Codex, and the open changes at the same file.
- **Found:** the program for shortening exists and works; the start script used it only for Claude Code.
- **Not a repeat:** main still gives Codex the whole text; one case fails without this change.
- **Honest limit:** shown with invented texts on the real script. That Codex counts bytes was measured on Codex 0.180.0: texts it had cut were always about 10,110 bytes long, together with its own line of warning, while the number of characters varied. A later version of Codex may count differently. A text that fits as it is is given out unchanged; it names the agent, but not its role, as before.

## Constitution check

One completed run on 27 December 2026 at 13:16 Pacific, 113 standards, four possible points:

- **Fixed shares for the parts (Judgment Within Floors):** the shares are the ones that already hold for Claude Code; this change does not choose new ones. What the operator asked for stands before everything else: the orders for the conversation, the operator's own sentences and the wishes have their room first, and only what is left goes to the conversation. A wish is shown whole or not at all, and the missing ones are counted. A model that weighs the parts at every start would make a start depend on an answer that can be late or missing, at the very moment the agent knows least.
- **No temporary file, whole text (Never Silently Cut):** in this rare case the text goes out as it does today for every start on Codex. Giving out nothing would be worse, because the first and the last part still arrive. Codex itself says that it cut the text.
- **The agent has to read the rest itself (No Manual Work):** the things that must not be missed are in the text itself, so nothing has to be fetched for them. The file holds the rest, such as the list of abilities. It cannot be handed over at once, because Codex sets the limit.
- **Seven days for the saved text (Judgment Within Floors):** this is the existing time and is not changed. Every start and every shortening makes a new text with a new file, so a session that goes on after eight days gets a fresh one.

## Framework generality

This is a difference between frameworks, and that is why it was missed. Claude Code and codex-cli both limit what a hook may say, but codex-cli counts bytes and cuts the middle, while Claude Code counts characters. Both now get a text that fits. gemini-cli and any other framework get what they got before, because no limit is known for them.
