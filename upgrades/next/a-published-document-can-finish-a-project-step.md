# A published document can finish a project step

## What Changed

A project step that ends with a published document can now be found done. The document alone never proves a number.

## What to Tell Your User

If a project step ends with a document, your agent can now see that the document is there. Whether the step is really done is still judged separately.

## Summary of New Capabilities

None. This is a correction.

## Evidence

To be looked at after the installation: whether the first step with this check gets a result, and whether steps with a measured target stay open when only a document is there. The cases run the check with the real document store and the real web route: published, wanted version, newer version; a missing one, an older version, another project and one that cannot be read all give the same answer; a step with a measured target is not accepted; results survive a restart. Without the change six planned cases do not pass: three fail on their assertion, and three cannot run, because the function they test is new.
