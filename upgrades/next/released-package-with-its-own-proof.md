# A released package can be installed before npm lists it

## What Changed

The machines of one owner can install a release as soon as npm has accepted it, instead of waiting until npm lists it. Everybody else notices nothing.

## What to Tell Your User

Nothing to do.

## Summary of New Capabilities

A computer that installs one exact release can check a signed statement from the release job and install the package before npm lists it.

## Evidence

Read on 26 December 2026 on the certificate of a published release: source commit, trigger, hosted runner, run and attempt are fields of the certificate itself. Without a sign-in the code host answers 60 questions an hour for one address; that was used up during the trial, so the script asks through the signed-in gh tool first. New cases cover: a good file is accepted; another workflow, trigger, runner, source, run, attempt or tag is refused, also when the statement claims otherwise; npm's own proof, a missing or failed smoke test, changed bytes and another package are refused; without expected facts nothing is proven; a missing tag, run, statement or package means "not there yet"; a target folder that exists or appears meanwhile is never used, and a failed fetch puts nothing there; the packed file names the landing and package.json is put back; a smoke test that hangs holds up nothing; when packing or the checks before it fail, no file is named, the job goes on, and npm gets the folder with the command of before, once and with a named warning; the real npm runs the same checks for the folder and sends nothing when they fail; a named file that is missing or empty, or a file npm refuses, stops the release and is not tried in another way; only one short step that cannot fail the release follows the release commit; the server installs the proven file, takes npm on "not there yet", and installs nothing on "not valid". The signed offer itself can run only in a real release.
