- **Harm:** when an agent runs on Codex and its conversation gets long, Codex shortens it and then runs our start script again. The script gives out far more than Codex passes on, and Codex cuts the middle out. In the middle stand who the agent is, the sentences of its operator and the wishes it has learned. The agent goes on without them and may do again what it was asked not to do.
- **Smallest change:** the start text for Codex goes through the program that already fits it for Claude Code. That program now also knows how Codex counts, says who the agent is, and names a way to read the rest that Codex has.
- **Left out on purpose:** what Claude Code receives is the same byte for byte. Any other engine receives the whole text as before. The recovery script, the lists of wishes and the server are not touched.

# Side-Effects Review — Group: an agent on Codex still knows who it is and what its operator asked for after its conversation was shortened

**Version / slug:** `group-codex-keeps-who-the-agent-is`

**Change class:** correction — corrects: observed: on 27 December 2026 agents on Codex received their start text with the middle cut out, so who they are, the sentences of their operator and the learned wishes were missing — surface: what an agent on Codex is given at a start and after a shortening of its conversation

## Summary of the change

session-start.sh sends the start text of codex-cli through fit-recovery-output.mjs and names the engine. For codex-cli the program counts bytes, adds name and role from .instar/AGENT.md when the text has to be shortened, points to the shell instead of a Read tool, and makes every part smaller in the same measure when letters of more than one byte would go over the limit.

## Composition

The single member is upgrades/side-effects/codex-keeps-who-the-agent-is.md, with its plain record upgrades/side-effects/codex-keeps-who-the-agent-is.eli16.md and its release fragment upgrades/next/codex-keeps-who-the-agent-is.md.

## Decision-point inventory

One, by a fixed rule: whether the text is over the limit. Order and room of the parts are fixed too. No text is judged and no model is asked.

## 1. Over-block

None. No action is refused. What has no room is saved, and the text names the file.

## 2. Under-block

Very long lists are shown in part, each wish whole or not at all, and the last line counts the missing ones. If a later version of Codex passes on less, the text would be cut again; the limit leaves room of about a tenth.

## 3. Level-of-abstraction fit

Simplest sound route: the script that gives out the text, with the program that already shortens it for Claude Code. A second program for Codex would have to be kept equal by hand.

## Framework generality

This is a difference between frameworks, and that is why it was missed. Claude Code and codex-cli both limit what a hook may say, but codex-cli counts bytes and cuts the middle, while Claude Code counts characters. Both now get a text that fits. gemini-cli and any other framework get what they got before, because no limit is known for them.

## 4. Signal and authority

None. It arranges a text the agent is given anyway. See docs/signal-vs-authority.md.

## 4b. Judgment-point check

No judgment is made. No model call is added.

## 5. Interactions

The orders for the conversation, the verified operator, the lists of wishes and the note on answering in Telegram keep their places and come from the same sources. After a shortening Codex runs the start script, not the recovery script, so name and role had to come into this text.

## 6. External surfaces

What an agent on Codex reads at a start and after a shortening. No page and no message to a person changes.

## 7. Multi-machine posture

Each machine writes both files at its own update. The full text is saved in the private folder of the agent on the same machine, as for Claude Code, and goes away after seven days.

## 8. Rollback cost

Revert the commit; the next update writes the former script and program. No stored data changes.

## Conclusion

On the whole start script with invented texts, Codex receives name and role, the sentences of the operator and the wishes in less than 10,000 bytes, and Claude Code receives the same bytes as before. Codex passes on about 10,000 bytes. In a trial with 55 invented texts over the limit the largest result was 8,987 bytes. For Claude Code 60 invented texts gave the same result as before, byte for byte, at a start and after a shortening.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. Every start makes the text anew. Saved full texts are removed after seven days, as before.

## Evidence pointers

tests/e2e/session-hooks-full-run-injections.test.ts. Codex passes on about 10,000 bytes. In a trial with 55 invented texts over the limit the largest result was 8,987 bytes. For Claude Code 60 invented texts gave the same result as before, byte for byte, at a start and after a shortening.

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

## Second-pass review

**Reviewer:** No Security Stalls, a session that wrote neither the change nor this record, read the code on 27 December 2026.

**Verdict:** PASS

1. For Claude Code nothing changes. The reviewer took both programs out of the two versions and ran them on 47 texts, each at a start and after a shortening, with and without the file that holds the operator's sentences: 188 runs, byte for byte equal.
2. Making the parts smaller always ends: every round takes at least 100 off and it stops at 1,500, so there are at most 75 rounds. In 94 runs for Codex the largest result was 8,993 bytes and the slowest took 0.08 seconds.
3. Who the agent is stood in every text that had to be shortened, and the first sentence of the operator in every one that had such sentences.
4. If no temporary file can be made, the whole text is given out as before. A new script beside an old shortening program passes one more word, which the old one ignores.
5. Noted, and said in the record above: a text for Codex that fits as it is gives the name of the agent but not its role, as before.
