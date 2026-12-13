# Upgrade Guide — vNEXT

<!-- bump: patch -->

## What Changed
The pre-send link check (the URL provenance part of the convergence check that runs before a message goes out) no longer opens links to test them. A recent change had it fetch an unknown link once from the agent's machine and let the link through if it answered. Because the text it checks can carry links from anyone, that fetch could be steered, through redirects or names that point at private addresses, into requests the agent never meant to make from its own machine. The check is now network-free again: hosts on its known list, the agent's own tunnel host and its sibling machines pass as before; any other host is reported, as the check did before that change. The report no longer advises confirming a link with curl; it says to use a link from known provenance on a supported host, or to leave the unrecognized link out. The INSTAR_URL_PROBE switch no longer has any effect.

## What to Tell Your User
Your agent's check on links it is about to send you no longer visits those links itself, so a link someone else wrote cannot make your agent's machine contact places it should not. A link on a site the check does not already know will again be paused for your agent to confirm before it reaches you. You do not need to do anything.

## Summary of New Capabilities
No new capability. The link check makes no network requests.

## Evidence
A security review found that the fetch added to the link check could be pointed at unintended addresses from the agent machine. The unit test file tests/unit/convergence-check-url-resolves.test.ts now runs the real shipped script with logging stand-ins for curl, wget, nc, dig, nslookup and host first on the path, the test-runner skip removed, and asserts none of them is ever called for unknown, made-up, private-looking or many links, that listed and own-tunnel hosts still pass, and that the report text gives no network instruction.
