<!-- bump: patch -->
## What Changed
The pre-send link check (the URL provenance part of the convergence check that runs before a message goes out) now does what its own refusal tells the sender to do. Before, it only accepted hosts on a fixed list, so a real public page on a host not on that list, such as a GitHub Pages site, was refused even after the sender had opened it and it answered. Now, before refusing a link on an unknown host, the check opens it once: if it answers (status 200 to 399, redirects followed) the link passes. A made-up domain does not answer, so it is still refused, as is a page that answers 404. Each probe has a 4 second limit and at most three links are probed per message. An IP address or a private-network name (.local, .internal, .lan, .home) is never probed and stays refused. Only web links are probed. The probe is skipped under the test runner, and setting INSTAR_URL_PROBE to 0 turns it off.

## What to Tell Your User
Your agent could not send you a link to a real public page when that page lived on a site its link check did not already know, even though the page opened. That is fixed: a link that actually opens now goes through, while a made-up address is still stopped. You do not need to do anything.

## Summary of New Capabilities
No new capability. The existing link check now accepts a link that opens.

## Evidence
On 11 Dec 2026 the check refused the ladder progress page, a public GitHub Pages link that answered 200, three times (twice at 11:29 PT for topic 155884 and once at 13:19 PT in an agent note). The script's host list includes github.com but not github.io, and nothing in it tested whether a link resolves. New unit tests run the real shipped script with a fake curl and no network: a 200 or 301 passes; 000 and 404 are refused; IP and private names are never probed; at most three probes per message; the off switch works; listed hosts are never probed.
