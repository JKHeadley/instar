# Tests for how the pre-push check narrows its related-test search

Before a change is pushed, a local hook runs a few tests. When the change touches product code, the hook first scans the code's import lines to find which test files could be affected, then asks the test tool to confirm the related tests from just those candidates. If the scan reaches a setup file, which every test uses, the hook cannot narrow the search safely and asks about the whole suite instead.

Until now that narrowing was only tested piece by piece, never through the real hook with its exact commands. The new tests run the real hook in a throwaway folder with fake versions of git and the test tool, which writes down every command it gets.

They check three things. A change reached through a chain of imports, written with a `.js` name for a `.ts` file, makes the hook name only that one reached test, and an unrelated test is never named. When a setup file is reached, the hook names no candidates and still runs exactly the tests the tool returns. And when the second listing comes back broken or missing while the tool claims success, the hook fails, runs no tests, and prints its warning once.

Nothing in the hook changes, and nothing gets faster. These tests only make sure the current behaviour stays put.
