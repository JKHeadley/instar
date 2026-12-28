# Test Runs Can Keep Compiled Packages

When we test a change to our program, our test machine starts thousands of small test programs. Each of them needs the same toolboxes, which other people have written. Before a toolbox can be used, the computer translates it into its own language. That takes only a moment, but it happens again in every single test program, all day long.

Node, the program that runs our tests, can remember such a translation. It puts it into a folder and looks there the next time. Until now this did not work for us, because every test run gets a fresh folder of its own, and Node remembers a translation together with its place.

Now each run can have a small signpost in its folder, always in the same spot, that leads to one shared store. Seen from the signpost, every toolbox lies in the same place in every run, so Node finds the translation again.

Is an old translation dangerous? Node looks at the content of every file. If a toolbox has changed by one letter, it is translated anew. A test does exactly that: it changes a file and asks that the new version runs. The store never leaves the computer, and when it gets too big it is thrown away and starts empty. If anything about it fails, the run simply translates everything itself, as today.

The gain is small, a few seconds a run at best. So it is switched off after the installation. We switch it on for a trial, three runs with it and three without, one after the other in turn. If it saves less than five seconds a run, we take it out again.
