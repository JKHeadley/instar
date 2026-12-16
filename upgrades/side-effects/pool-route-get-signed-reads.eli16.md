# Pool views can read the other machines again (plain-English overview)

**Change class:** correction — corrects: observed: on 15 Dec 2026 every pool view read of another machine's routes was refused with 403 in all six machine pairs, because each machine has its own API token and the pool fan-outs sent the asking machine's token by bearer — surface: src/server/poolPeerFetch.ts and five direct peer fetches (provenance, playwright accounts, repos, relogin events, evolution archive), served by a new signed mesh verb pool-route-get

When one of the agent's machines showed a view across all machines (jobs, devices, topics, attention items and so on), it asked each other machine using its own password. Each machine has a different password, so every other machine said no. Now the asking machine sends a signed request instead, naming one read from a short fixed list. The other machine checks the list, reads its own page with its own password, removes any secrets from the answer and sends it back. No password crosses between machines. A request that is not exactly on the list is refused, and it is never retried with a password.

## Seen before

- **Searched:** the other signed reads between machines and the open fix for refused machines.
- **Found:** none found for these pages (searched 15 Dec 2026); signed reads already cover accounts, history and transcripts.
- **Differs:** this covers the remaining pool reads with a fixed list.
