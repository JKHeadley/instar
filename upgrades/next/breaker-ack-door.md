<!-- bump: patch -->
## What Changed
When automatic repair of a test machine has stopped, or will stop the next time that machine falls behind, the Machines page now says so at the top and gives you one button that lets repair run again. The same item appears in your Needs You list. Before this, the only way to acknowledge it was a typed command.

## Why
A machine that kept falling behind during planned installs had its automatic repair blocked until a person acknowledged it, and there was no button to do that.

## What Stays the Same
The acknowledgement itself is unchanged: it needs your dashboard PIN and lasts 24 hours by default. Machines with nothing stopped show no card. The page says plainly when it cannot tell.

## What to Tell Your User
If a machine's automatic repair is stopped, you will see it at the top of the Machines page and in Needs You, with one button. One tap lets repair run again for the next day.

## Summary of New Capabilities
A Machines-page card and a Needs You item, with one button that lets repair run again, for a test machine whose automatic repair is stopped or about to stop.

## Evidence
Unit tests in tests/unit/console-machines.test.ts: a card for a stopped machine and for one that will stop on its next episode; none once an acknowledgement is in force, or when too few episodes remain in the window; a "can't tell" note when the reading fails or is missing; and an amber headline when a card shows. Integration test tests/integration/line-steward-routes.test.ts: the new read-only fields, and the acknowledgement showing in the read after a PIN ack. Rendered at 1280x728 and 390x844 from sample data.
