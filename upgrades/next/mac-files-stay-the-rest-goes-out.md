# Only the tests that need a Mac keep to one

## What Changed

When a change is meant to be tested outside, the tester now asks which parts of it need a Mac. A changed test that starts a shell stays on a Mac. For a changed source with a place for macOS, every test stays that can reach it: directly, through other files, or because a worker or a second program is started by its place. A test that reaches an import nobody can follow, or that names the built program, stays as well. All other tests go out.

The whole change still stays home when its paths say so, when such a source was deleted, is no code, or is reached by no test at all, when the reading fails, or when more than 550 test files in all would need the Mac. The Mac runs its files one after another: a much longer list comes near the time after which that part is ended, and keeps the Mac from its other work.

## What to Tell Your User

A change with one small part for macOS no longer waits for the one Mac with all its tests. Only the tests that need a Mac run there, and the others run outside at the same time.

## Summary of New Capabilities

None

## Evidence

To be looked at after the installation: the log line that names the number of test files kept on a Mac, for the first changes that go out this way, and that every one of their test files has exactly one result. The cases of the first question expect a list or nothing instead of yes or no, so they fail without the change. Of the others, one keeps a single changed test on the Mac and sends the rest; one keeps the tests that import a changed source for macOS, also through a second file, and finds them in the question to the other Mac; two hold that a red test or a missing file on that Mac is never a green. Four cases cannot run without the change, because the function they call is new; they are not called proof. Two more hold that a failed reading and a list that is too long send nothing out. They would pass without the change as well, because then nothing went out at all.
