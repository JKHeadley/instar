<!-- bump: patch -->
## What Changed
On a Mac, `instar server restart` stopped the agent's background service, waited one second, loaded it again and then said "Server restarted" without looking. When the old copy was still shutting down, macOS could load the service without starting it, and the agent stayed offline until someone started it by hand. The restart now waits until the old copy has really gone (up to 30 seconds). It then checks that the service is running with a process. If it isn't running, the restart starts it once more, and if that fails too it says so plainly and exits with an error instead of claiming success.

## What to Tell Your User
On 11 Dec a restart left the agent offline for several minutes on one Mac, three times, until it was started by hand. Restarts now check that the agent really came back and start it again if it didn't, so a restart no longer silently leaves the agent down.

## Summary of New Capabilities
No new capability. `instar server restart` on macOS now confirms the service runs (and names its process id) before reporting success.

## Evidence
11 Dec 2026, Mac mini: `instar server restart` at 20:44:32 printed "Server restarted via launchd (ai.instar.echo)". Port 4042 then gave no answer for about 8 minutes, and `launchctl print` showed state = not running, runs = 0, last exit code = (never exited), although the job has RunAtLoad and KeepAlive set. A manual kickstart brought it back (healthy 20:53). The same state recurred after the 21:09:16 restart (kicked at 60 s, healthy 21:10:31), and earlier the same day the install console's kick guard had to start it at 60.4 s. Unit tests use a scripted launchctl: a loaded-but-not-running job gets exactly one plain kickstart, a job still unloading is waited for, a nested state line is not mistaken for the job's own, and a job that never runs is reported as failed. The parser read the live Mini job (pid 94147, matching `launchctl list`) and reported a missing job as not loaded.
