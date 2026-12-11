# ELI16 — The test build retries its publish, and waits longer for the registry

## What this is for

Every change that lands is turned into a signed test build and published to npm, then checked and installed on the four machines. A clean update needs that to happen without anyone stepping in.

On 11 Dec two of these builds failed because of outside services, not our code:

- One failed while publishing. npm signs each build in a public signing log first, and that log answered with a server error, so nothing was published.
- One published fine, but the check afterwards gave up too early. The registry had the new version, but the build's signature record was not readable yet when the check asked for it.

## What changes

**Publishing (the careful half).** If publishing fails, the job asks the registry whether that exact version is already there before trying again. If it is, an earlier try worked, so the job stops and does not publish again. If it is not there, it waits 15 seconds, then 30, and tries again, three tries in all. After three failures it fails as before.

**Checking (the safe half).** This half only reads. If the signature record is still missing, the check keeps reading it every 30 seconds for up to 10 minutes. Any other problem fails at once, as before. If it still can't read the record, the last line says plainly that the build was published, and that only the check should be re-run, never the publish.

## What it does not change

What gets built, what gets published, and every check on it stay the same. Nothing here can publish a version twice.
