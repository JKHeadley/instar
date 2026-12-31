# Ask for help internally when project progress cannot be checked

## What Changed

Store the consecutive count and the two handoff results on the existing assessment record for that conversation. The third counted miss normally alerts the session responsible for the project. A miss at least a day after the first alerts the coordinating session. If the responsible session is missing, the coordinating session gets the request immediately.

## What to Tell Your User

When the agent repeatedly cannot check a project’s progress, it asks for help internally. While this computer cannot read another computer’s project history, local checks continue. This computer counts no misses and sends no requests for help for as long as that gap lasts. You do not need to do anything.

## Summary of New Capabilities

The project status response includes unreadableAssessments. It gives the consecutive count when the record is complete and returns null when the count cannot be established.

## Evidence

The replay uses 45 hourly assessments of one event across two computers and a rotated journal. It expects one request at check three and another at check 25. The tests exercise separate handoffs, an absent recipient, an immediate refusal, an exception, two queued turns during repeated gaps in peer history, recovery of a newer handoff, a skipped scan, a replay and a readable assessment. The route and lifecycle tests check the count without disclosing letter details.
