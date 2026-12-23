# Why some jobs ran again after a restart

A scheduled job can miss its time because the computer or the server was off. When the server starts again, the scheduler looks for such jobs and runs them late. That is useful. The trouble was how it decided that a job was late.

It looked at the gap between the next two planned runs and called a job late after one and a half times that gap. That works for a job that runs every hour. It fails for a job that runs at 09:30 and 17:30. The gap during the day is 8 hours, so the limit was 12 hours. The gap during the night is 16 hours. After a restart at 06:18 the evening run was more than 12 hours ago, so the job ran again, although nothing had been missed and the next run was only three hours away.

The scheduler now asks one more question first. Did a planned time really pass since the last run? If not, the job waits for its normal time. The old limit still applies as well, so this change can only prevent runs. It never adds one. A job that missed its time and is late enough under the old limit still runs once after the restart. A job that is only a little late still waits for its next planned time, as it did before.
