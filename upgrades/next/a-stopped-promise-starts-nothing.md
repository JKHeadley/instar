# A promise made before a stop does not start the conversation again

## What Changed

A promise a session made before you stopped the conversation no longer starts that conversation again. It waits until you write there.

## What to Tell Your User

If you stop a conversation, an update it had promised waits too. Write there again, and the promise is taken up at the next pass.

## Summary of New Capabilities

None. This is a correction.

## Evidence

No live case is counted: the fault was read in the code. After the installation it is tried once on a separate test agent with an invented promise and a stop. With the real record of stops, the real reminder pass and the real server around it: a promise due after a stop stays open and unchanged, nothing is sent and nothing starts, both in the same server life and after a restart. Once the person writes again, it is taken up, also without a restart. A stop of everything behaves the same. If the record cannot be read, the promise is held, this is reported once, and it goes on after the repair. A stop that arrives while the late line is being sent prevents the handing back, and the line is not repeated. A control passes with and without the change: a later promise and another conversation go on as before.
