<!-- bump: patch -->
## What Changed

Recommended services re-offers, slices C and D.

Slice C, the `state-loss-risk` problem: every completed snapshot restore (CLI or restore route) attempts to write a small restore marker (`state/restore-marker.json`, time and snapshot id only), even when disabled. Once a ledger and owner are available, the first eligible check per start tries to clear a readable marker, even when disabled. No re-offer is triggered while disabled. A retained marker can be seen on a later start. With the switch on, a restore under 30 days old on a single machine with no verified GitHub backup re-offers GitHub state backup.

Slice D, the `address-repeatedly-down` problem: an outage counts only after the agent's address was seen up (direct or through the relay) and the tunnel's own self-heal then gave up. It counts once per real outage: the tunnel's 15-minute retries after giving up, a start where the address never came up, and a restart after an intentional stop all count nothing. The count is kept per machine. Three within 24 hours re-offers Tailscale, or Cloudflare once Tailscale is a yes or was already re-offered for this. Off behind `recommendedServices.reoffers.enabled`; with it off, outages aren't counted.

## What to Tell Your User

Nothing changes yet (off by default). When it's on, if the agent's web address goes down three separate times in a day without fixing itself, it asks about Tailscale (or a Cloudflare fixed address) once more. After restoring from a backup on a single machine with no off-machine copy, it asks about GitHub backup once more.

## Summary of New Capabilities

- `state-loss-risk` and `address-repeatedly-down` re-offer sources; a problem kind may name an alternate service. No new routes.

## Evidence

- Unit: outage window (including the exact 24-hour edge), alternate choice, and the outage counter (never-up start, retries, intentional stop, late attach, both up states). Integration: three outages, a restart mid-count, spread outages, the Cloudflare alternate, switch off. E2E: a stand-in tunnel's real lifecycle moves reach the ledger (a never-up start with retries counts nothing; three real outages record one problem), and a restore marker is read at start and cleared.
