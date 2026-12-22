# Why the checks can finish sooner

Before a proposed change can join the main version, the computer builds a copy that includes both. It then runs checks that look for problems in the combined code. For example, one change might remove a permission that another change still relies on. Each could pass separately while the combination fails.

Most of these checks only read files. They used to take turns, even when one could safely get started while another was still looking through the code. Now up to four can run together. One check writes a report. It gets its own turn so that nobody reads a half-written report.

On a test machine the same checks took about a minute in the old order and 26 seconds with four running together. Other machines may see a different saving. If the list of checks changes, the computer returns to running them one at a time.

Every check must still pass. When one fails, the computer stops starting new checks and lets the ones already running finish. It reports the first problem it saw, even if another check times out later. You do not need to change any settings.
