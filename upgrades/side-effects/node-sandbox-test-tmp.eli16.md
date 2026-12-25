# A sandbox test that depended on where the temporary folder lies

**Change class:** correction — corrects: observed: on 24 December 2026 the sandbox test for a Node install under home failed twice in a check run whose temporary folder lies under /tmp, and stopped an unrelated change — surface: tests/integration/feedback-execute-dns-sandbox.test.ts

Before a change is accepted, thousands of tests run. One of them starts a small program inside a sandbox, a closed room with strict rules about which folders may be read. It builds a pretend home folder, puts a link to the Node program in it, and checks that Node can be found there.

One rule of the room says: the shared folder /tmp may not be read, because other programs leave their files in it. That rule is right. But on a Mac, /tmp is only a signpost to another folder. On one test computer the pretend home was placed behind that signpost. The program had to follow the signpost to reach Node, was not allowed to, and reported that Node does not exist.

So the test was red on that computer and green on the others, although the program under test did nothing wrong. It stopped a change that had nothing to do with it.

Now the test writes down the real address of its pretend home, without the signpost. The rules of the room stay as they were, and the test still checks everything it checked before.

## Seen before

- **Searched:** the history of this test file and the check runs of that computer that are kept
- **Found:** three earlier repairs of the same test file for other causes; no earlier run of it on that computer
- **Differs:** this one repairs only where the test puts its folder
