# The quota forecast is on by default, and one test uses a fake clock

**Change class:** correction — corrects: observed: an ordinary agent with a pool could not show a forecast without a separate configuration change; and on 29 December 2026 one test case read 136 milliseconds where it demands at least 140, in a full test run of a change that has nothing to do with it — surface: people asking how long the remaining quota might last and the test runs of the program

These two small changes share no file and are tested together.

If your agent has an account pool, you can ask how long the remaining quota may last. The forecast alone never moves or pauses work. If you ask to balance unused quota, it can help move that one conversation to another account. An existing opt-out stays in effect.

A test measured a fixed waiting time with a stopwatch that was started a moment too late, so it could fail by chance. Now it moves a fake clock by hand. The program itself does not change.

To undo both, revert the change.

## The quota forecast works without a separate setting

If your agent has an account pool, you can ask how long the remaining quota may last. The forecast alone never moves or pauses work. If you explicitly ask to balance unused quota, the forecast can now help move that one conversation to another account. An existing opt-out stays in effect.

For example, you might want to know whether the account you are using is likely to last until its next reset. The estimate uses recent local readings, so it can change when your usage changes. A new account may have too little history for a useful estimate. Without a pool the recorder does not start.

You can keep working on the same account while looking at the estimate. If you do ask to balance the remaining allowance, the agent needs fresh information before it can choose a destination. The request covers one conversation. It does not give the agent permission to move other work later on a timer.

To undo the change, revert it.

## The lease deadline is checked on a fake clock

When an agent runs on several computers, one of them is in charge. It tells the others so at short intervals. If none of them answers, it must stop waiting after a fixed time and go on.

A test checks this fixed time. It sets it to 150 milliseconds, makes all other computers silent, and used to measure with a stopwatch how long the answer took. It demanded at least 140 milliseconds.

On 29 December 2026 it read 136 and failed, although the program had waited long enough. The stopwatch was started too late: the call had already begun and had signed its message before the stopwatch ran. On a busy computer that takes some milliseconds, and exactly these were missing at the end. Fifteen milliseconds of work inside the call give 136.

Now the case uses a fake clock that the test moves by hand. At 149 milliseconds there must be no answer yet, at 150 there must be one. The speed of the computer no longer matters, and the check is sharper than before. The program itself does not change.
