# Checking the command guard after an update

An agent gets a safety check when it is first set up. An update writes that check again. The two installers produce the same instructions, with different explanations in four comment blocks and one extra blank line at the end of the updated copy. The same long list of examples was running against both copies. The update test alone took about 91 seconds on the Mac Mini.

The initial installation still runs every example. The update test reads both scripts from a fresh installation fixture and compares them line by line. It allows the four named explanations and the final blank line to differ. A change elsewhere fails the comparison and shows the first differing line. The update test also checks a harmless request and two refusals, then checks that only the refusals were logged. The examples are input to the guard. The guard never executes them.

The separate setup template has different instructions. It still gets its full set of examples. Nothing changes in the guard that runs on anyone’s machine.
