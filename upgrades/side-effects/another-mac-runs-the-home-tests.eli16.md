# Another Mac Runs The Home Tests

Before a change to our program goes out, all its tests run. A second lane can have most of them tested on borrowed Linux machines while the first machine tests another change.

Some tests only make sense on a Mac. Until now they always ran on the machine that directs everything. But this machine also answers people. When we tried it, one of its answers took eight seconds, because the tests and the answers wanted the same computer at the same moment.

Now a second helper can be named in the settings. It sends exactly these tests to another Mac that has time. The directing machine still decides alone. It asks for the result of every single test file, it checks that the right version was tested, and it accepts no result twice. If anything is missing or unclear, the change simply goes back to the first lane and is tested there from the beginning, as before.

If no second helper is named, nothing changes.
