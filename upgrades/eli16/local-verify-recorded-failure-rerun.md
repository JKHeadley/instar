# A failed test can be run once more, on purpose, when two readers say the failure is not the change's fault

When a change fails on the test line, asking again still just reports the failure. Now, if two reviewers have looked and agree the failure has nothing to do with the change, the line's coordinator can ask for one more full test of exactly that version. It can do this only once per version. A full line does not use up that one chance. If the second test also fails, that version stays failed. The first failure is kept on record next to the new result.
