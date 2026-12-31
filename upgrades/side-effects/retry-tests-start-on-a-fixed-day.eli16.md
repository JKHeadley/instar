# The tests of repeated jobs no longer fail on the last day of the year

Instar runs jobs at set times. If a job fails, it is tried again a few times with longer and longer pauses, and then it rests until its next regular time.

A test checks that the number of repeats has an end. It does not wait for hours. It winds its own clock almost seven hours forward and counts: one start and six repeats, seven in all. So that no regular start gets in the way, the test gave its job a start time that seemed far away: midnight on 1 January.

On 31 December that is not far away. A test that begins in the evening and winds its clock seven hours forward reaches midnight. The job starts anew, quite rightly, and the test counts ten instead of seven. On 31 December 2026 this made the check of the main version at GitHub red, and nothing was wrong with the program.

Now the clock of this test always starts on the same day in June. The next 1 January is then more than six months away, whatever the calendar on the wall says.

Nothing changes in the program itself.