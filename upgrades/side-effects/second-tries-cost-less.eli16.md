# A second try repeats only what failed, and a restart does not test main again

**Change class:** correction — corrects: observed: On 30 December 2026 a failed case passed alone in two seconds, and the run stayed red because its whole file did not fit into the rest of the same 60 seconds.; A restart started a complete check of a main version that was already green, ahead of changes that were ready. — surface: the machine that tests changes before they land and the test line

These two small changes share no file and are tested together.

Tom has one wrong word in a test of twenty. He may write it once more and has a minute. It is right after two seconds, but then he had to write all twenty again in the same minute and did not finish. Now he writes only the wrong word again. At the end of the day the whole test is still read once more.

A shop checks every key before it goes on the hook. One key turned only at the second try; it is fine, but nobody wrote that down. The next morning somebody missed the tick and checked all keys again while customers waited. Now a note hangs there: fine, second try. The big check still comes at its usual hour.

To undo both, revert the change.

## The one more try repeats the failed cases, not their whole file after them

Tom writes a spelling test with twenty words. One word is wrong. His teacher says: "You may write that word once more. You have one minute."

Tom writes the word. This time it is right, and it took him two seconds.

But then the teacher says: "Now write all twenty words again, in the same minute." Tom hurries. The minute is over at word fourteen. "Too bad," says the teacher, "the test does not count. Come back this afternoon and start again."

That was silly, because the word was right! Now Tom writes only the wrong word again. If it is right, the test counts. If it is wrong again, or he needs more than a minute, it does not. And at the end of the day the teacher still reads the whole test once more, to be sure that nothing else is wrong.

To undo the change, revert it.

## A restart no longer checks the main version again only because a test needed a second try

Instar tests every change before it becomes part of the main version. When one test fails by chance and passes on a second try, the change may still land. But such a run leaves no clean proof behind.

That had a side effect. When the server was restarted next, it looked for the proof, did not find it, and could not tell why. So it tested the whole main version again at once. On 30 December 2026 that took more than half an hour, and changes that were ready had to wait.

Now the server writes down why the proof is missing. A restart that finds this note for exactly the same version does not test again at once. A clock orders a complete check of the main version after a limited time anyway, and it still does.

Everything else stays. If the main version is red or in doubt, if somebody asked for the check, if another computer was in charge in between, or if the reason is not known, the check starts at once.

One limit stays too: until the next complete run on this computer, a change that was tested on another computer still cannot use its result as proof here.
