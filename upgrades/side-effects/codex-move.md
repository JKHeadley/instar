# A running Codex session at its usage limit moves to an account with room: side effects

**Change class:** correction — corrects: observed: running Codex sessions were refused at their usage limit for more than twenty minutes while another Codex account of the same agent had room — surface: a conversation that works in Codex goes on under another account of the agent, as it already does in Claude

Tier 1. Runtime files: src/monitoring/rateLimitDetection.ts, src/core/UsageWallRescue.ts. Test file: tests/unit/usage-wall-codex.test.ts.

- **Harm removed.** When the account of a running session reaches its usage limit, the server moves the session to another account that has room. For Codex that never happened, because the server did not recognise the line that Codex shows. Seen on one day: three running conversations were refused for more than twenty minutes each while another Codex account had room.
- **Smallest change.** The server already watches for the limit line and already knows how to move a Codex session with its conversation. Only the recognition of the line was missing. No setting, no store and no second way to move a session is added.
- **Left out on purpose.** A menu under the limit line is not recognised, because nobody has kept such a screen yet. Other wordings, such as the credit limit of a workspace, are not recognised either. A session whose conversation has no number yet cannot be moved and stays as it is today.
- **In both cases.** A conversation works in Codex when the account reaches its limit. The program refuses the next step. About ten minutes later the session starts again under another account of the agent, with its conversation and with the message that was refused.
- **Over-block.** The line counts only when it starts in the first column, as Codex itself writes it, and when nothing but indented rows and the empty input box follows. The same words in a letter, in a test or in the output of a command are indented and move nothing.
- **Under-block.** If the wording of Codex changes, the session stays where it is, as today. If no other Codex account has room, nothing is moved and nobody is told anything new. An old limit line that still stands on the screen after its reset asks for a new reading at most every ten minutes, and nothing moves.
- **Layer and authority.** In the place that already recognises the limit line of Claude. The choice of the account and the move stay where they are. It gets no new power. See docs/signal-vs-authority.md.
- **Interactions.** The move asks the same questions as for Claude: only an account of the same program, never one that is left out, and a protected session is refused before anything is stopped. The first look at a limit asks for a new reading of the account, so the move follows at the next look, about ten minutes later.
- **Multi-machine posture.** Machine-local by design: machine-local-justification: physical-credential-locality. A running session and the sign-ins it can move to live on one computer.
- **External surfaces.** Nothing new is shown or sent. For Codex the notice that promises a restart after the reset is left out, because it would not be true.
- **Rollback.** Revert the commit. No migration or state repair.

## Constitution check

One run of the constitution check on 2026-12-31, on the whole text without the numbers of the test runs: 4 findings. None changed a line of the program.

- Judgment Within Floors, the ten minutes: this pause is not new. It is the pause the existing rescue has for every program. The first look finds an old reading and asks for a new one, the second look decides on it. A shorter pause would change Claude too and is left out of this change.
- Framework-Agnostic, words of Codex in the shared file: true, and it was so before. The same file already recognises the limit lines of both programs. Moving them into the adapters would be a larger change without a gain for the person.
- Live-User-Channel Proof, a stand-in took the place of the model: true. The text says what was seen and what was not. The first real case after the installation is read in the session's own log; that is recorded as an open promise with an owner.
- A Refusal Stays a Refusal, no word when no account has room: as today. This change adds no new notice for that case and names it as a limit. The existing notice about the limit promises a restart that Codex does not do, so it is not sent. Nothing that a person was told before is taken away.

## Seen before

- **Searched:** what happens today to a running session at its limit, for Claude and for Codex, and earlier changes to the limit line.
- **Found:** the watching, the choice of an account and the move with the conversation exist for Codex too. Only the line was not recognised.
- **Reused:** all of these. The curved apostrophe in the line was learned from an earlier fault, where an invented line passed a test and the real one did not.
