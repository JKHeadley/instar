# New agents offer help setting up outside services

## What Changed

After a new agent delivers its first reply, it can show you services it can set up. Each service has a No button. If a voice note later proves unreadable, for example, the agent may ask about transcription again. It still needs your approval. Agents already marked at creation can also receive this first list. Older installations without the mark keep their previous defaults.

LIVE: on with the installation

## What to Tell Your User

A new agent shows you once which outside services it can set up for you, for example a safe place for passwords. You choose what you want, and a no stands. To never get the list, tell your agent, and it sets recommendedServices.offers.enabled to false. To never be asked again after a no, it sets recommendedServices.reoffers.enabled to false.

## Summary of New Capabilities

New agents offer the list of outside services by themselves, and may ask again after a real problem.

## Evidence

Both revisions passed type checking on the original base and again on release 1.3.2721. The change also passed type checking with main on 26 December 2026. The cases cover a delivered reply, explicit refusals, an older agent whose owner was admitted separately, and a failed reminder followed by a successful retry. The list was turned on for new agents without the two separate runs the plan first called for, one on a test agent and one on the development agent.
