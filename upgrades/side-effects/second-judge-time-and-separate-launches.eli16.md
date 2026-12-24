# More time for the second judge, and separate launches in a test

**Change class:** correction — corrects: observed: 13 of 15 backup judgments since 21 December 2026 were given up at the five-second limit — surface: how long the server waits for the backup model when Jev cannot say whether a Telegram message asks for a stop

These two changes share no file and are tested together. When a message may ask the agent to stop and the first judge does not answer, a second one is asked. It had five seconds and ran out of them 13 times in 15 calls. It now gets 6.3 seconds, which is what the eight seconds of the whole check leave. Some answers will still be late; plain stop commands never needed this judge.

The other change concerns only a test. It starts Claude twice, once normally and once locked down, and both starts used one folder. A late helper of the first start could look like a leak of the second. Now each start has its own folder, and a real leak still turns the test red.

## The second judge of a stop request gets a little more time

When you write to your agent, it checks whether the message asks it to stop at once. The plain commands, like "stop", are recognised immediately and need no judge.

For other wording, such as "please leave that alone right away", a fast judge reads the message. If that judge does not answer, a second one is asked. The second one had five seconds. If it needed longer, the agent gave up and treated the message as an ordinary one.

From 21 to 23 December the second judge was asked fifteen times. It answered once. Thirteen times it ran out of its five seconds, and once a sign-in failed.

The whole check may take eight seconds, and the first judge uses at most one and a half of them. So the second one can have six point three seconds without anybody else having to wait longer than allowed. It now gets them.

This helps in some cases, not in all. In one week the same model answered 56 of 100 short questions within five seconds and 70 of 100 within six point three. A much longer wait is not possible: after ten seconds the part that delivers your messages would give up and start again.

What a yes or a no leads to is the same as before.

## A locked-down test launch gets its own home folder

Some of our internal calls to Claude start locked down: they must not load personal settings, such as a small program that hands out a key. A test checks this with two launches. The first is a normal one and must load the settings; that shows the test can see it. The second is locked down and must not.

Both launches used the same folder, and a marker file in it showed whether the settings had been loaded. The first launch was stopped as soon as the marker appeared, and the marker was removed. But if a little helper of the first launch was still on its way, it wrote the marker again. Then it looked as if the locked-down launch had leaked.

Now each launch has its own folder. A latecomer can only write into the old one. We also checked the opposite: if the locked-down launch really does load the settings, the test still turns red.
