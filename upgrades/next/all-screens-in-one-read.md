# The session check reads many screens with one program start

## What Changed

Every five seconds the server looks at each running session: its folder, the last rows of its screen and its process number. It started a small terminal program for each of these, up to four per session. It now reads all of them with one start for every 20 sessions. A session that is not in that answer, or an answer more than two seconds old, is read on its own as before.

## What to Tell Your User

With many sessions open, the server spends less of its time on checking them and answers sooner.

## Summary of New Capabilities

None. The same check costs less.

## Evidence

On 25 December 2026 this part of the code started 5,052 terminal programs in five minutes, which held the server for 24 seconds of that time. Reading many screens one by one took 374 milliseconds, the same screens in one start 14 to 18. In 86 live comparisons the text cut from the shared read was the same as that of a single read; in 37 further ones the screen had moved in between, and none was wrong. The first new test is red without the change. Not yet observed on a running server.
