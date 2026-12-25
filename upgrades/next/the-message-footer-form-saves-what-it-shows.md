# The message footer form saves what it shows

## What Changed

In the form "Message footer", the choices are locked for the moment a save takes. If the save fails, they open again with everything as you had set it. If you close the form and open it again at once, it stays open.

## What to Tell Your User

The message footer form no longer says "Saved." about a choice it did not send.

## Summary of New Capabilities

None. This is a correction.

## Evidence

In Chrome on 25 December 2026, on the shipped page with made-up conversations and simulated answers, "Saved." stood beside a tick and beside a conversation that had not been sent, and a form opened again was closed after a second. With the change "Saved." stands beside exactly what was sent, and the form opened again stays open with its tick. Eight cases in a new file run the shipped page with its own form and answer the save themselves: a tick during the save; a conversation chosen during it; a tick in the second after it; a failure and a second save; the form closed and opened again before the timer; another form open by then; an ordinary save; and a form closed after a save. Five are planned to fail without the change; three are controls.
