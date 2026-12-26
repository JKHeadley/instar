# A restart whose stop failed is not reported as done

## What Changed

Before: after a failed stop the restart typed into the old window and was reported as done. After: it ends with the refusal "could not be stopped; it was not restarted", and nothing is typed. A restart whose stop worked goes on as before.

## What to Tell Your User

If I could not stop a session, I no longer count it as restarted.

## Summary of New Capabilities

None. This is a correction.

## Evidence

When a restart cannot stop the old session, it goes on to the start all the same. The start finds the old window under the same name, types its text into it and reports the restart as done. The session is the old one, as stuck as before. No live case is counted: the server log says "Refreshed" in exactly this case and cannot show one. A test that fails on the old code shows the fault. New cases: 2 in tests/unit/SessionRefresh.test.ts, one for an ordinary restart and one for a restart from scratch. On the code before the change, exactly these 2 of the 52 cases in the file fail, as planned. With the change, joined with main of 26 December, 310 unit, 56 integration and 2 end-to-end cases pass and none fails; the silent-fallback check and the fixed-wait check are among them. All 58 lint steps and the type check pass. The session, the terminal and the start are stand-ins; the part that restarts sessions is the real one.
