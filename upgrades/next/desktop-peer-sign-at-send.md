<!-- bump: patch -->

## What Changed

When a machine checks whether another machine's remote desktop is ready, it now signs that request at the moment it first sends it, after any test of which network route is alive, instead of before testing any route. Each signed request carries an increasing number, and the receiving machine refuses any request whose number is lower than one it has already accepted from the same machine. The check used to sign first and then spend up to a second testing a dead route, so requests signed later reached the target first and the check was refused as a replay. If the first send fails and another route is tried, the same signed request is reused, so a copy that did arrive is refused instead of running twice, exactly as before. Desktop setup and the calls that act on the target are unchanged.

## What to Tell Your User

Remote desktop to another machine no longer shows "could not check" just because one of the network routes to it is down.

## Summary of New Capabilities

None. A fix to the existing remote desktop readiness check.

## Evidence

On 2026-11-29 the Studio's check of the Mama PC failed every time with HTTP 403 while the Mama PC's own desktop reported ready. The Mama PC's security log showed 259 replay refusals of Studio requests between 23:12:10 and 23:12:35 UTC, each a few numbers below the last accepted one (gaps 2 to 555), and the Studio's route health showed the Mama PC's Tailscale route marked dead with traffic on Cloudflare, so the check waited on a connect test before sending. New unit tests: the request is signed after the dead route's connect test and carries the later number; after a fetch attempt, later routes reuse the same signed request; the signing function is not called when no route is reached; the probe passes no up-front signature at all; without the option, the once-made headers ride every route unchanged; and the availability probe is the one caller using it.
