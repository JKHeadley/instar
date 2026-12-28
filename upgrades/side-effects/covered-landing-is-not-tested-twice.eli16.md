# No Second Test Of What Was Just Tested

Changes to our program are tested before they go in. Sometimes two changes go in close together, and each was tested without the other. That is allowed when they touch different things. But afterwards somebody must test both together once, to be sure.

Usually this happens by itself: the next change is tested on top of both, and so covers them. Only when no such test comes along does our main computer test everything once more. That takes 35 to 50 minutes, and the computer is slow for everybody during that time.

This morning it did that for nothing. The next change had been tested on top of both and was fine. The computer even asked GitHub about it. But it did not wait for the answer. It started the big test at once, and the answer came one second later: already covered.

Now it waits for the answer. If the answer is yes, there is no second test. If the answer is no, or if GitHub cannot say, the test starts in the next round, about half a minute later. If GitHub does not answer at all, the test starts twenty minutes after the landing at the latest.

Nothing is tested less than before. Only the test of something that was just tested is gone.
