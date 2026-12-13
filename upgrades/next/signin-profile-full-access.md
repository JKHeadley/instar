<!-- bump: patch -->
## What Changed
The sign-in profile guard follows the owner's decision of 11 Dec 2026: the agent has full access on its own machines and accounts for every action except one that costs money. It no longer refuses Playwright, CDP or browser-tool automation of a registered profile, whether its accounts are owned by the agent or by the operator. Each automated launch, registered or not, is recorded in `.instar/logs/signin-profile-automation.jsonl`: time, tool, profile id, the accounts' owner (agent, operator, mixed or none), the origins named, kind of action, a short digest and the decision. The command text is never recorded, and neither is any account identity. If the record cannot be written, the action is not blocked: the same line goes to `.instar/logs/hook-errors.jsonl` and a warning is shown.

Two refusals stay:
- An action that looks like it spends money (`spending-needs-owner-yes`). The agent asks the owner one yes or no naming the amount.
- Automating a site's check that a person is present, such as a CAPTCHA (`site-human-presence-check-refused`).

Both read only the command text, so they are a backstop, not a guarantee, and the refusal text says so. A corrupt profile registry no longer blocks. The CDP sign-in repair browser and the browser-tool startup check stop refusing sign-in profiles too. The server-owned Telegram broker profile stays private, as before.

## What to Tell Your User
Your agent can now use its browser accounts, its own and yours, for anything you ask, without stopping to ask permission each time, and every use is written to a log. It still stops for two things: anything that would spend money, where it asks you one yes or no with the amount, and a site's check that a real person is there, like a CAPTCHA, which stays yours to answer.

## Summary of New Capabilities
- Browser automation of registered profiles (agent- or operator-owned) is allowed, and every automated launch is recorded.
- Kept refusals: spending money (owner yes or no with the amount) and a site's human-presence check.
