# Focused screens run the tests that check every source file (plain overview)

Before a change goes into a full test run, which takes about twenty minutes, a quick "focused screen" runs only the tests that seem related to the change. It decides what is related by following the code: if a test loads the file you changed, the test runs.

Some tests work differently. They open the whole source folder, look at every file in it, and check a rule, for example "every place that starts a child process guards its pipes". These tests load almost none of the files they check. So when you change one of those files, the focused screen does not think the rule test is related, skips it, and says the change looks fine. Then the full run, twenty minutes on, fails on a rule you could have seen in seconds. That happened on 7 December with the pipe-error guard test.

The fix is a written list of the tests that read the whole source folder (95 of them today). Whenever a change touches the source folder, the focused screen also runs everything on that list.

A list like this goes stale when someone adds a new rule test and forgets to add it. So there is also a small test that looks through every unit test, finds the ones that open the source folder, and fails if any of them is not on the list. It also fails if the list names a file that no longer exists. That keeps the list complete without anyone having to remember it.

What it costs: a focused screen of a source change runs up to 95 extra quick tests, a minute or two at most. What it saves: a twenty-minute full run that fails for a reason the screen could have caught.
