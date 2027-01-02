# A project the agent stopped restarting no longer says it needs a look

## What Changed

A project whose automatic restarts the agent stopped now shows the state label "I stopped retrying" instead of "I stopped retrying: needs a look". The capability index description uses the same label. The state key, sorting, mark, and explanation line under the label are unchanged.

## What to Tell Your User

Projects that your agent stopped restarting now read "I stopped retrying" instead of "I stopped retrying: needs a look". You do not need to change any setting or take any action.

## Summary of New Capabilities

None. This is a correction.

## Evidence

Without the change, the planned checks fail on their assertions: the unit check expects a project the loop gave up on to read "I stopped retrying" (never paused by the owner, while done still wins), and the end-to-end check expects a project whose restarts stopped, with no recent work, to return state "stopped-retrying" and stateWords "I stopped retrying" from GET /work/projects. The unit check verifies that a parked, stalled project maps to state "stopped-retrying", that PROJECT_STATE_WORDS["stopped-retrying"] equals "I stopped retrying" without mentioning a pause, and that a verified done verdict still overrides parked. The end-to-end check boots the server with a parked project whose breaker tripped and whose last activity is three days old, reads GET /work/projects with a bearer token, and checks that the row carries state "stopped-retrying" and stateWords "I stopped retrying".
