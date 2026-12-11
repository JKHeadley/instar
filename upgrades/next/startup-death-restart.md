<!-- bump: patch -->

## What Changed

A conversation's session that stopped on its own while starting up stayed stopped until a person noticed. On the Studio on 11 December, the "Disk Steward" session stopped 20 seconds after an account switch resumed it. The stop was written down, but nothing restarted it, and the conversation sat dead for 43 minutes. The reaper's restart queue only hears sessions the reaper ended itself, and the dropped-message restart only runs when a person's message was waiting.

Now a session tied to a Telegram conversation that stops on its own during startup is restarted through the same restart the recovery paths already use: after 30 seconds, and if that one also stops while starting, again after 2 minutes. If the third start also fails, it stops trying and raises one high-priority attention item that names the session ("Disk Steward keeps stopping while it starts; I tried twice"). A start only clears the count once that session has lived past its startup window, so a session that reaches its prompt and then dies seconds later cannot loop. It does not restart when the operator stopped the conversation, when the conversation is standing down to another machine, when a session for it is already running, or when the server is shutting down. Job sessions are left alone.

The record of a startup death now also keeps the last screen of the session more often. The screen sample used to start only after a 15-second grace period, so a session that stopped between 15 and 20 seconds had none. Sampling now starts on the first check; the grace period still guards the "is it dead?" judgement as before.

## What to Tell Your User

If a conversation's session stops by itself right after starting, I now restart it on my own, twice at most. If it still will not start, you get one alert naming it instead of silence.

## Summary of New Capabilities

Topic sessions that die during startup are restarted automatically (30 s, then 2 min), with one attention item if both restarts also die. Startup-death records keep a screen sample from the first check.

## Evidence

Incident: Studio, 11 Dec 2026 08:15:46Z, session "💽 Disk Steward", exit code 0 after 20 s following an account-swap resume, log line "Died DURING STARTUP. No startup tail sample was available."; restarted by a person 43 minutes later. Unit tests: tests/unit/startup-death-restart.test.ts (budget and listener: 30 s then 120 s, third death alerts once, survival resets, live session, operator stop, stand-down, shutdown, non-startup and job deaths ignored), tests/unit/startup-death-restart-server-wiring.test.ts (composition root), and two new cases in tests/unit/session-manager-is-session-alive-async-tristate.test.ts (sample inside the grace period reaches the death record; a not-yet-visible pane is neither sampled nor judged).
