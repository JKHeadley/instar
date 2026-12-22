# Notes between the agent's own sessions on one computer are addressed "local" again

## What happened

Before a message leaves, a check reads it. One of its rules protects the owner: if a message hands a design over for review, it must include a link the owner can open on their phone. Notes between the agent's own working sessions are not reviews for the owner, so the rule lets them through, but only when the note is sent in one exact way that proves it stays on this computer, and part of that proof is the address "local".

Every note one session receives from another ends with a short line saying how to reply. That line gave the sender's full computer name instead of "local", even when the sender was on the same computer. Sessions that followed it were stopped whenever their reply mentioned a design, and had to reword it. It happened at least four times in three days.

## What changes

The reply line now says "local" when the sender is on the same computer, using the very same name the delivery system already treats as this computer. A sender on another computer still gets its full name. The check itself does not change at all, so nothing it stopped before can now get through.

## How we know it works

Tests build the reply line for a sender on this computer, on another computer, with no known computer name, and from a different agent, and check the server hands the formatter the same name it hands the delivery system.
