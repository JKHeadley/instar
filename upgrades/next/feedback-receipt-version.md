<!-- bump: patch -->
## What Changed

The answer of `POST /feedback` names the report number and the running Instar version together: its `message` starts "Report <number>, filed on Instar <version>.", and the new field `instarVersion` holds the version, or `null` when it is not known.

## What to Tell Your User

When I report a problem for you, I now give you the report number together with the version it happened on. You can compare that with the version a fix came out in.

## Summary of New Capabilities

None. This is a correction.

## Evidence

Report fb-135e3043-add was filed on 1.3.1944 and the first published version with its fix is 1.3.1952. The receipt gave only the number. On the old code the four new test cases fail; with the change they pass.
