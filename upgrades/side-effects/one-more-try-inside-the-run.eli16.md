# One More Try Inside The Run

When we change our program, a test machine runs tens of thousands of small tests on it. Sometimes one of them fails although nothing is wrong, for example because the machine was busy for a moment. Today such a single failure often sends the whole test run round again. That takes about ten minutes, and other changes wait meanwhile. In two weeks this happened 26 times.

Our program can already repeat one failed test file alone, right away. But it refuses that when the test uses the part of the program that was changed. The idea behind it is good: there the failure could be real.

Now we try something for two days. If only one or two tests fail in the whole run, they get one more try, alone and for at most a minute. If they pass, the run counts as passed. If they fail again, it counts as failed, as before.

There are limits. A test that the change itself touches gets no second try. A test that was saved once gets no second saving in these two days. And every try is written down with the first error, so that somebody can look for the cause the same day.

The price is known. A mistake that shows only now and then could slip through on its second try. That is why the trial ends by itself after at most 48 hours, and why it ends at once if such a mistake reaches the main version. Then we count: minutes saved, tries needed, mistakes let through.

It is switched off after the installation. One setting with an end time switches it on. Afterwards we decide with the three counts: it stays only if no mistake got through and it saved whole test runs; otherwise it is taken out again.
