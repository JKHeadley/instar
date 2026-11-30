# The fixer's test copies are recognised as its own

**What this is.** The automatic fixer writes a fix in its own copy of the code, then proves it before opening a pull request. It does this in separate fresh copies: one where the related tests must fail without the fix (the "base" copy), one where they must pass with it (the "head" copy), one for the code-style check (the "gate" copy), and sometimes a reference run. Each copy is told which version of the code it is based on, so the checks compare against the right starting point.

**What went wrong.** A safety guard stops git commands that could change the real instar source code. It lets the fixer work only in folders it recognises as the fixer's own. Its list held the main copy, the publish copy and the base copy, but not the head, gate or reference copies. So on 29 Nov, the first attempt that got this far (attempt 6, after the earlier sandbox fix went live) passed the base check, then the guard refused to set the version in the head copy. The fixer marked its run "degraded" and the attempt sat in "verifying" with nothing running.

**What changes.** The list of recognised folder names now includes the head, gate and reference copies. A new test reads the fixer's own list of folders and checks every copy is recognised, and that its other folders (the review folder, the reports folder, the temporary folder) are not, so the two lists cannot drift apart again.

**What stays the same.** The guard still allows only the same short list of git commands in these folders, and the version pin still has to be one exact form. Nothing outside the fixer's own copy folders is affected.

**Decision needed.** None. It is a one-line widening of an existing allowance, undone by reverting the commit.
