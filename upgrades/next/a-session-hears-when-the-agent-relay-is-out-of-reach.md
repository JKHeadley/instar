# A session hears when the agent relay is out of reach

## What Changed

A session that the agent names for it now hears when this machine cannot reach other agents while messages wait, and again when that is over.

## What to Tell Your User

Your agent can now notice by itself when it has lost the connection to other agents, and one of its own sessions looks after it. You are not asked anything.

## Summary of New Capabilities

- `threadline.peerDarkNotice.relayLetterSession` (optional) names a running session of the agent that gets one letter when the agent relay is out of reach while messages wait, and one line when it is back.

## Evidence

To be looked at after the installation: whether the first real incident brings exactly one letter and one line. It is rare, so this may take weeks. The cases run the real sentinel with the real letter and a real file: nothing while the named session is not running; one letter when it is, also after a restart and over several passes; one line at the end; a new incident is told again, to the session named now; nothing without a name, nothing on a standby, no notice to the owner. A file that cannot be written brings no second letter and does not end the pass. Without the change three cases are red: two cannot run, because the function they test is new, and one fails on its assertion, because no call arrives.
