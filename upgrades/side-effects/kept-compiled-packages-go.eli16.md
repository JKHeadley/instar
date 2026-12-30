# A Shortcut That Saved Nothing Is Taken Out

Our test computer starts thousands of small test programs for each change. We had an idea: every one of them translates the same toolboxes for itself, so why not keep the translation and use it again? We built that, switched it off by default, and tried it.

The trial was honest and the answer was no. A full test takes about 7,400 seconds of work, spread over many helpers. With the kept translations it was 7,407, without them 7,399: no less at all. The runs with it did end five seconds sooner, out of ten minutes. But runs differ by that much from one to the next anyway, and the tests had not become quicker.

The idea was not silly. In a small trial with short tests there was a gain of a few percent. But most tests spend their time elsewhere, and there the gain disappears.

What do you do with a tool that does not help? You can leave it in the drawer. Then everybody who opens the drawer has to ask what it is for and whether it is in use. We take it out: sixty six lines go.

The tool was switched off everywhere, so nothing gets slower and nothing works differently. If somebody has the idea again, the numbers are written down here.
