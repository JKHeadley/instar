<!-- bump: patch -->

## What Changed

Machine self-maintenance, watch-only, is now on for every agent, not only development agents. Every night a paper drain records what a scheduled restart would have done on this machine, which delays and safety holds would have applied, and how long each kind of work took to reach its own stopping point (`logs/machine-drain.jsonl`, `GET /machine-maintenance`). The honest lock reading (`GET /machine-maintenance/lock-state`), the post-restart proof and the dry-run browser sweep come with it. None of them can restart a machine or stop work, and none sends a message, calls a model or signals another process.

A missing `machineMaintenance.enabled` is now treated as on; nothing is written to your config, and the feature is off the development-only list. Setting `machineMaintenance.enabled: false` turns it off again, read live. The parts that reach the owner, a model or another process stay on development agents only until the live proofs named in docs/specs/machine-self-maintenance.md pass: the wedge sampler (judge calls, the optional owner notice, the gentle SIGCONT rung, its canary clean-up), the enrolment offer, and Restart now with its restart actuator. On other agents their routes answer 503 and `wedge` reads null, as before. Skip, Unskip and Change window (dashboard and owner phone) change the controls every agent on the machine shares, so they now answer 409 `controls-not-here` on a non-development agent. The browser sweep now also stops when `machineMaintenance.enabled` is false. A non-development agent that had `machineMaintenance.enabled: true` set by hand loses the three parts above and the control writes. Existing agents get one CLAUDE.md sentence refreshed in place to say the feature runs on every agent.

## What to Tell Your User

I now keep a nightly note of what a planned restart of this machine would involve: which work would have to pause and how long it would take to reach a safe stopping point. I can also tell you whether the screen is really locked and which browsers I left open. Nothing restarts and nothing is stopped; this only watches, and it sends you no messages.

## Summary of New Capabilities

Machine self-maintenance, watch-only (`GET /machine-maintenance`, `GET /machine-maintenance/lock-state`), is live on every agent by default. Rollback: `machineMaintenance.enabled: false`.

## Evidence

On the development agent (Echo), read 2026-12-21 from the maturation ladder: 30 closed paper-drain nights in the last 30 days against a bar of 14, none opened late (harm ceiling 5%), soak 18 of 14 days. Second readings on 2026-12-21: Claude Fable 5.2 promote, GPT-6.3-astra promote.
