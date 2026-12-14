# Isolation re-run walk: following the test runner's package shortcuts

When a test fails during a pull request check, Local Verify may re-run just that test alone to see if the failure was a fluke. It only does that when the test cannot reach the code the pull request changed. To decide, it walks the test's imports.

The walk followed only imports written as relative paths ("./x" or "../y"). But the test runner has a shortcut: an import of "@sagemindai/threadline-core" is redirected to the package's source in this repository. The walk did not know the shortcut, so a test of that package looked unrelated to a change inside the package. A real failure caused by the change could have been re-run alone, passed, and been waved through.

What changes: the walk now knows the runner's shortcuts, exactly as they are written in the test config, and follows them into the package's source. If a test imports one of the repository's own packages in a way the walk cannot follow exactly (a package without a shortcut, or a path inside the package), the walk refuses, and the test is not re-run alone. A test pins the shortcut list to the config, so changing the config without updating the walk fails loudly.

Nothing that was refused before becomes allowed. Today the new refusals match no test; they only guard future ones. Undoing the change is a revert.
