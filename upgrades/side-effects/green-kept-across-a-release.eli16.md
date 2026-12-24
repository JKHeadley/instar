# A passed test stays passed

Every change is tested in full before it goes live. That takes eleven to twenty minutes on our fastest machine.

Sometimes the shared main version is under suspicion at that moment, because its own check has just failed. Then a change may only go live if it was tested on exactly the current version. Any other change that has passed waits until main is cleared.

But there was a gap. After each change that goes live, the system adds a small release note, which only raises the version number. If such a note was added while the test ran, and main was under suspicion, the passed test was thrown away and the whole test ran again.

Without suspicion the system looks more closely: only a release note in between? Then the test still counts.

Now it looks just as closely in both cases. If only a release note came in between, the passed test waits. When main is cleared, the change goes live with the next round, ten minutes later at most.

If another real change came in between, the full test runs again, as before.
