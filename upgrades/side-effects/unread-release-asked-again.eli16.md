# A release that could not be read no longer makes a green change run twice

Every change is tested before it joins the main line. While it is being tested, another change may join first. If the two have nothing to do with each other, the finished test still counts. That saves ten minutes each time.

To be sure, the program looks at everything that joined in between. After most changes there is also a small automatic entry, the release: a new version number and its notes. The program checks that this entry really holds nothing else. For that it asks the code host several questions.

Sometimes the code host does not answer. For an ordinary change the program already knew what to do: no answer is not a no, so it keeps the good result and asks again a little later. But for a release it only noticed when the very first question went unanswered. When a later one did, it found no proof and concluded that something was wrong with the release. The good result was thrown away and the whole test began again.

Now the program remembers whether a question went unanswered. If so, it keeps the good result and asks again, at most three times. If there is still no answer, it tests the change again, so nothing waits for ever. If the release was read and really is not right, nothing changes: a new test, at once.

It is like a clerk who finds a form without a stamp. Before, every missing stamp meant starting over. Now the clerk first asks whether the stamp office was closed.

To undo the change, revert it.
