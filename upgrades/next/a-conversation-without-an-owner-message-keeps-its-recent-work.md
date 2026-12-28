# A conversation without an owner message keeps its summary of the recent work

## What Changed

When an update from the agent is refused as the start of a purpose, its description of the current work is kept as a note. The note is shown as the recent work with the line that no owner message stands behind it and that it says nothing about the purpose. A later note replaces an earlier one, by turn and then by time. The first message of the owner removes it. While a conversation has no purpose yet, the periodic update also reads the last three texts the agent wrote, scrubbed and cut, so that the summary names the work.

## What to Tell Your User

In a conversation you have not written in, I keep track of what I was doing when it gets shortened, and I do not mistake that for what you want.

## Summary of New Capabilities

None. This is a correction.

## Evidence

Tried on copies of real conversations of both kinds of session with a real model: each got its summary, no message of the owner left the short text, and the packet stayed verified. The trial showed that summaries made from tool results alone described the sample and not the work; that is repaired here. Cases: an agent message and a periodic update each leave the summary with its label, and no purpose; the prompt of the first owner message never holds the note, and neither does that of an agent message; updates that finish out of order; a lost write is repaired; the note stays on its machine; the project page does not change.
