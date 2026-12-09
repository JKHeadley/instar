# Test waits stretch on a busy computer instead of failing too early (ELI16)

Many tests start something and then wait for it to happen, for example a file to appear or a server to answer. Most of them use one shared helper called waitFor. It checks again and again and gives up after a fixed time, five seconds unless the test asks for more. When the computer is busy running lots of tests at once, things that normally take two seconds can take seven or eight. The helper gave up anyway, the test failed even though nothing was broken, and a whole full test run went red, which costs a lot of time for everyone waiting on it.

Now there is one setting that says how much slack to give under load, three times by default. The helper stretches every wait by that amount, but always stops a little before the test's own overall time limit, so if something really never happens the test still fails with the helper's clear message saying what it asked for and how much it stretched. A wait is never made shorter than before. If the time limit cannot be read, the helper just has no cap, and a real failure shows up as a plain test timeout instead of the helper's message, which is no worse than today.

Tests that wrote their own copy of the wait helper do not get the stretch until they switch to the shared one. Nothing in the product changes; this only affects how long tests are willing to wait.
