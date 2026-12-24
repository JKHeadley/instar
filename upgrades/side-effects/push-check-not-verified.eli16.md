# The check before a push says when it checked nothing

Change class: correction — corrects: observed: a push whose affected tests could not be listed in time ran 0 tests and was reported as "Tests failed" (reported 26 November 2026, still so on main of 23 December) — surface: the check before a push

Before new code is sent off, a small program looks for the tests that belong to the change and runs them. Looking for them can take minutes on a busy computer, and after a time limit the program gives up. Then it has run no test at all.

The code was held back in that case, which is right, but the last line said "Tests failed". Whoever read it went looking for a broken test, and there was none.

The line now says that nothing was verified, that 0 tests ran, and what to do: push again or run the full set. The code is still held back. When a test really fails, the old line stays.
