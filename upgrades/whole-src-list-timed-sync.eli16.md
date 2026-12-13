# A test that reads every source file is now on the list (ELI16)

Before a change goes into the shared code, a quick check runs only the tests related to the files it touched. Some tests don't relate to one file: they read every source file and check something about all of them. The quick check can't tell those apply, so we keep a list of them and always run them when source code changes. A guard test fails if such a test exists but isn't on the list.

A new test for the slow-work recorder reads every source file, but nobody added it to the list, so the guard failed the full test run. This change adds that one name to the list. Nothing in the product changes.
