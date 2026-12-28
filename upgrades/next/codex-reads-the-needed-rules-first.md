# Codex reads the needed rules first

## What Changed

The rules a Codex session needs in every turn now stand in the part of AGENTS.md that Codex reads, in new files and after every update.

## What to Tell Your User

If your agent runs on Codex, it now reads the rules on asking you, on outgoing messages, on time estimates, on outside services and on work copies. Before, they stood too far back in its file and Codex left them out.

## Summary of New Capabilities

None. This is a correction.

## Evidence

On a copy of a real file, many times longer than the limit, the eight sections now end in the first half of the part Codex reads; before, the five rules stood far behind it. A new file has them whole before the limit too. No line was lost, and a second run changed nothing. Completing a new file took about 0.1 seconds. Seven new cases and one longer setup case. Six fail without the change: an agent set up with Codex only, a new file, a long identity file, an update that adds everything else, an old file with the rules behind the limit, and a heading that stands twice. Two guard what must stay: a file already in the right order and a file written by hand.
