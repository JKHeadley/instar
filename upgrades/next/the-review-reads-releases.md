# The check of requests reads pull requests and releases

## What Changed

The daily check of what a person asked for reads pull requests and the published release now; until now the server never gave it its readers, so every change read as unknown. A live change closes a request only when its title plainly covers all that was asked. A read that fails leaves the state as it was, and the result of the review says `couldNotCheck: releases`. A newer release alone no longer counts as progress, and a first answer never lifts a rejection.

## What to Tell Your User

When a change you asked for is live, I can now see that myself and take the request off your open list. If only a part is live, it stays open.

## Summary of New Capabilities

None. This is a correction.

## Evidence

One case starts the real server with a small program in the place of the GitHub one: the review it started reads the pull request and the release, and closes the request; without the connection it is red. One line over the real route shows that a server without an update check answers `couldNotCheck: releases`. One case in the review tests shows the three failures: no comparison is no miss, a silent GitHub leaves the state, and a newer release alone asks nobody again. Two cases hold a rejection: the first answer of GitHub closes nothing, a merge after it may.

Real requests, real pull request titles, real release comparisons, the real judge; read only, nothing was written to the record. Twenty-three finished requests that name a landed change:

- **Without the new rule:** 17 of 23 were closed in at least one of two runs. Many of these were wrong, because the change covered only a part. With a change that belongs to another request, 3 were closed.
- **With the first wording:** one of two runs closed a complaint about a whole kind of failure on the repair of one case. So the rule was sharpened before this change went on.
- **With the rule as it stands here:** four runs, the same 3 of 23 closed in every run. Each was compared with the person's own words and is right. With a change that belongs to another request, none of 23 was closed.

So this check closes few requests, on purpose. The others stay open until the person says so or another proof exists.
