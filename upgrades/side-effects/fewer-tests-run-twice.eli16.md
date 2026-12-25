# Fewer tests run twice

**Change class:** correction — corrects: observed: on 25 December 2026 one stuck start of the file helper used up the whole budget of 300 seconds of a test in a full run, the fourth stuck helper since 15 December; on 25 December 2026 the test of the quality page needed a second try because the computer had set its clock back by 80 ms; on 25 December 2026, reading the merged second lane (#5182) before its first use, two tests written for it fail on main: after the setting is removed during a run, the green lands in the middle of the other run, and the first machine starts nothing; on 25 December 2026 at 07:46:31 the merge watcher answered busy while it was landing #5193 itself, and the next test run (#5194) started on the main before that landing — surface: the test of portable jobs and the test of the quality page and a run of the second machine that is still going when it is turned off and the answer of the merge watcher to the test line

These four small changes share no file and are tested together.

A test starts a small helper program about sixteen times. Now and then one start got stuck, and the test waited five minutes and failed over a change that had nothing to do with it. Now a stuck start is stopped after twenty seconds and made once more. Two in a row still fail the test. The product does not change.

A page leaves out measurements that lie in the future. A test writes a measurement and reads it a moment later. In between, the test computer had set its clock back a little, so the measurement seemed to lie in the future and was missing. Now the test writes it one minute in the past. The page does not change.

Our changes are tested on one computer, and a second one can help. A change tested by the helper must not go in while the first computer is in the middle of a test, and the first computer never has to wait for the helper. Both rules looked only at the switch: when somebody turned the helper off during its test, the rules were gone in that moment. Now the line remembers which change it gave to the helper, and that one is finished by the same rules. Turning the switch off means: no new change for the helper.

Two helpers work together. One tests changes, the other puts tested changes into the program and is called the watcher. The tester waits for the answer of the watcher before it begins the next test, so that this test holds the newest version. But the watcher also puts changes in by itself every ten minutes. When both happened in the same seconds, it answered that it was busy or could not find the change, and the next test began with the version from before and could count for nothing. Now the watcher finishes first and then says that the change is in.

To undo all four, revert the change.

## A stuck file helper no longer costs a test five minutes

An agent can hand a scheduled job over to another computer. The files of the job are written by a small helper program. A test checks the whole way: hand the job over, install it, update it, and put the old files back when something goes wrong.

The test starts the helper about sixteen times. Each start normally takes less than a tenth of a second. Now and then one start gets stuck and never answers. We have seen that four times since 15 December 2026, and we do not know why it happens.

For a user this does no lasting damage: the real program stops a stuck helper after three seconds, undoes the half-finished install and can try again. The test, however, waited five minutes for the stuck helper and then failed. Yesterday we repaired this for one step, putting the old files back. Today it happened in another step.

Now the test gives each start twenty seconds and makes it once more if it got stuck. If the second one gets stuck too, the test fails, so a helper that is really broken is still found. Every stopped start is written into the test's output, also when the test passes, so that we can keep counting.

The change also adds one sentence of advice for people who write tests: a program that a test has just written needs at least twenty seconds for its first start, because macOS checks new programs first.

## A test of the quality page survives a clock set back

We have a page that shows how well our features do over time, as small charts. The page leaves out any point that lies in the future, because such a point would have a wrong time.

A test checks that page. It writes a measurement with the present time and reads the page a moment later. It expects to see that measurement as the newest one.

Computers correct their clocks now and then. On 25 December 2026 our test computer noticed that its clock was a little fast and set it back by 80 thousandths of a second. That happened just while the test was running. For that short moment the new measurement lay in the future, the page left it out, and the test failed. It passed when it was run again, but the second try cost time, and it had nothing to do with the change that was being tested.

Now the test writes its newest measurement one minute in the past. A small correction of the clock can no longer push it into the future. The test still checks everything it checked before: both measurements, their values and the difference between them. We tried it with the clock set back by 80 thousandths and by five seconds. The old test failed both times, and the new one passed.

## Turning off the second test computer costs no other run

Our changes are tested on one computer. When many wait, a second computer can help with one more. That help can be switched on and off while everything runs.

A change tested by the helper must not go in while the first computer is still in the middle of its test, because then that test would have been made with an old version. So the helper's change waits politely for the gap between two tests. And the first computer never has to wait for the helper: it simply takes its next change.

Both rules looked only at the switch. If somebody turned the helper off while it was still testing, the rules were gone in that moment, although the test went on. The helper's change could then go in at the wrong time, and the first computer could stand still until the helper had finished.

We switch the helper off before every update of the program and when the computer runs short of memory, so this would have happened often.

Now the line remembers which change it gave to the helper. Turning the switch off means: no new change for the helper. The one it already has is finished by the same rules as before.

## The test line learns at once that a change has landed

Two helpers work together here. One tests changes. The other puts tested changes into the program; we call it the watcher.

When a test ends well, the tester calls the watcher: "please put this one in", and waits for the answer. Only then does it begin the next test, so that the next change is tested together with the newest version of the program.

But the watcher also goes round by itself every ten minutes and puts in whatever is ready. Sometimes both happen in the same seconds. Then the watcher is just putting the change in when the tester calls. It answered "I am busy" or, a little later, "I cannot find it any more". Both were true, but neither helped: the change was in, and the tester did not know. It began the next test with the version from before. That test could then count for nothing and had to be done again, almost ten minutes of work.

Now the watcher finishes first and then gives the answer that matters: "it is in". The tester looks at the newest version and starts from there.

Nothing is put in that would not have been put in before. Only the answer is better.
