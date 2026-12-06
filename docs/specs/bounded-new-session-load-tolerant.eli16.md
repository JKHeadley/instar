# bounded-new-session: test time limits that a busy machine can meet (plain-English overview)

**What this is.** When the agent starts a terminal session it gives tmux a time limit, so a stuck tmux can never freeze the agent. The test for that feature uses a fake tmux that either answers at once or hangs, and checks what the agent does in each case.

**What was wrong.** The test shortened the time limits to 400 and 300 milliseconds for every case, including the cases where the fake answers at once. On a busy machine, just starting the fake (a tiny shell script) can take longer than that. Then a quick "it worked" looks like a timeout, and a quick "it failed" gets handled as a timeout too. That is exactly what happened on the M5 tonight: the test failed there and wrongly counted against an unrelated change.

**What changes.** Only the test. Cases where the fake answers at once now get generous limits (5 seconds), so they can never be mistaken for a timeout. Cases that are meant to time out still use the short limits, because the fake hangs for 30 seconds there and the short limit always fires first. The two "it came back in time" checks now ask for well under the 30-second hang rather than a tight sum, which still proves the agent forcibly stops a stuck tmux.

**What it does not change.** The real time limits in the product (10 seconds to create, 5 seconds to look up) are unchanged.

**What you need to decide.** Nothing. It is a test-only fix.
