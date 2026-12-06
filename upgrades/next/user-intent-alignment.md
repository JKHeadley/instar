<!-- bump: minor -->

## What Changed

The agent now keeps a ledger of what its person asked for. Each message from the owner or a team member is read once and filed as a request, with the person's own words stored encrypted. The ledger also records what the agent promised in reply. A light review every four hours and a full review each day check every open request against what is actually true: the change merged and released, the switch turned on, the document delivered. Activity alone does not count. The review ranks the open requests and writes one summary document for the owner. When a request is stuck, it sends one message to the session that owns the work. Sessions can read the ledger but cannot close or change a request. A scoped session sees only its own conversation, and a team member sees only their own requests. The feature is on for development agents that have an owner channel. Other agents get it later through the maturation ladder.

## What to Tell Your User

I now keep a running list of everything you have asked me for. I check each item against what has actually happened, not just whether work is moving. Each day I write a short summary of what is open, what is stuck and what is done. When something stalls, I nudge the session that owns it. Your words are stored encrypted. When you delete a conversation in the app, its words become unreadable on every machine.

## Summary of New Capabilities

- `GET /intent/requests` lists requests, with filters for open ones, state, project or conversation. `GET /intent/requests/:id` returns one request with the person's words and the agent's promises.
- `GET /intent/watchlist` shows what the review is watching. `GET /intent/review/latest` shows the latest review passes.
- Registry First row: "What has my person asked for? / is it really done?"

## Evidence

The work ran on the M5. tsc was clean, the 7 new unit files passed 69/69, the routes integration test passed 10/10, the feature-is-alive e2e passed 4/4, and the self-action convergence ratchet passed with the new routing controller. All 25 existing files the change touches pass, and lint passed 55/55.
