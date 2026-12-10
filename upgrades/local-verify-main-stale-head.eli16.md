# The test line notices when main itself is broken (ELI16)

Every change gets tested on top of main, the shared copy of the code. If main itself is broken, every change fails, and nothing can merge until someone fixes main. The test line has a check that watches main's health, but it only re-tests main when something new is merged into it.

Last night a test with a fixed date stopped working when that date passed. Nothing was merged, so main was never re-tested. The health check said "healthy" for 86 minutes while every change failed on the same test.

The fix: when two different changes, both tested on the current main, fail on the same test, that test is probably broken in main itself. The line then raises one high-priority alert and re-tests main straight away. If main really is broken, the usual "main is red" handling takes over. If it isn't, the only cost is one extra test run. Replaying last night, this would have raised the alarm 29 minutes before the fix merged.

When only one change is waiting, one failure might be that change's own fault, so the line doesn't raise an alert. But if main hasn't changed for two hours, it quietly re-tests main anyway. A fresh main was just tested when it merged; an old one might have gone stale. Last night that would have caught it from the very first failure, almost an hour sooner.
