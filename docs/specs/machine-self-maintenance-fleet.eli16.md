# Machine self-maintenance on every agent (fleet rung), in plain words

## What this change is

Machine self-maintenance is the part of Instar that will one day give a long-running machine a planned, safe restart. Today it only watches. Every night it runs a "paper drain": it writes down what a scheduled restart would have done on this machine, which work would have had to wait, which safety holds would have applied, and how long each kind of work took to reach a safe stopping point. It also reads whether the screen is really locked, checks after each restart that the agent's own parts came back, and records which browsers the agent opened and which of them a sweep would close. None of these can restart the machine or stop any work, and none sends a message, calls a model or signals another process.

Until now all of that ran only on development agents. This change turns the watching parts on for every agent. A missing setting now means on. Writing `machineMaintenance.enabled: false` in an agent's config turns the whole feature off again, read live.

## What stays on development agents only

Three parts reach the owner, a model or another process, and the approved parent design keeps the fleet free of them until the live proofs L1 to L7 have passed ("No enrolment is offered and nothing restarts before then"):

- the frozen-machine ("wedge") sampler: it asks a model for a verdict on each new wedge condition, can send the owner a notice when that is switched on, can resume frozen app launches with SIGCONT when its gentle rung is switched on, and ends its own leftover canary app;
- the one-time offer to sign a machine up (a message to the owner);
- the Restart now card and the code that can actually restart a Mac or Linux machine.

This change keeps all three on development agents only, in code, through one small build plan that tests check for a fleet agent, a development agent, the off switch and a throwaway agent. On every other agent their routes answer 503 (and the status shows no wedge reading), exactly as before. A fleet agent whose owner had set the switch to true by hand used to get the sign-up offer, Restart now and the wedge sampler; it no longer does, which is what the parent design asks for.

Two more things only a development agent may do: change the machine's shared care controls (Skip, Unskip, Change window, from the dashboard or the owner's phone), because every agent on the machine shares them; and keep the browser sweep running when the main switch is off (now no agent does).

So the fleet gets no new message, no model call, no spending, no signal to any process and no write to anything another agent relies on.

## Why now

The parent design's evidence bar for the watch-only drain is 14 rehearsal nights with no undeclared work. The development agent has 30 recorded nights in the last 30 days, none opened late, over an 18-day soak. Two outside readings (Claude Fable 5.2 and GPT-6.3-astra) recommended promotion on 2026-12-21.

## Safeguards

- A throwaway agent never runs it, as before.
- The acting parts are behind a second check (development agent only) that unit, integration and end-to-end tests hold.
- Existing agents have one sentence in their instructions updated in place to say "every agent" instead of "a development agent"; nothing is written to their config.

## What a reader needs to decide

Nothing. The only owner-reserved step in this area, signing a machine up, is not offered by this change.

**Changed on 26 December 2026.** One part now acts on every agent: the browser sweep asks a finished browser to quit, once and never by force. Only browsers the agent opened itself and recorded count, and it keeps one that holds unsent text, a running download or a page it cannot read, or while somebody is at the machine.

**Changed on 28 December 2026.** The parts kept back above now also run on a machine whose owner has set `machineMaintenance.byItself` to `on` or `dry-run`. Before, that setting did nothing on an agent that is not a development agent, because the parts that read it were never built there. A machine without the setting, or with `off`, stays as it was. Practice stays practice, and a restart still needs the owner's recorded yes for that very machine. The shared controls (Skip, Unskip, Change window) stay with development agents.
