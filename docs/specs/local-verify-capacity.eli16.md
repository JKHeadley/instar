# A second machine for pull-request test runs — plain-English overview

The coordinator now accepts up to three remote machines, for four test slots including its own. Each remote machine runs one full test at a time after passing the coordinator's availability, software, policy, and signing checks. The original rollout below describes the first remote machine.

Before a pull request can merge, its tests run on the Studio, one pull request at a time, about 18 minutes each. On busy days more pull requests are waiting than the Studio can get through, even after this week's speed-ups. The Mac Mini sits mostly idle.

**What this adds.** The Mac Mini can run pull-request test runs that the Studio hands it. The Studio stays in charge: it keeps the line, decides what to hand over, and is still the only machine that merges. The Mini only runs the tests and keeps the result. The Studio then fetches that result and treats it like one of its own.

The Mini can take a waiting pull request even while an unrelated full test run occupies the Studio's only test slot. The Studio still gets first chance when its slot is free, and it keeps main-branch checks for itself. This stops an idle Mini from waiting for the Studio to start a check before it can help.

Before turning it on, the Studio must be able to reach the Mini's test service with credentials and an agent name the Mini accepts. If that check fails, the Mini stays out of the line.

**Why it's safe to trust the Mini's result.** Each hand-off gets a one-time id. The Studio accepts a result only if all of these hold:
- it answers exactly that hand-off;
- it tested exactly the code that was handed over (same pull request, same commit, same version of main);
- it used the same version of the testing program and the same rules;
- the Studio is still the machine in charge, without a hand-over in between.

Anything else is thrown away, and the pull request simply stays in the Studio's line.

**How the result comes back.** The Studio asks for it; the test machine does not send it by itself. While the test machine answers "still running", the Studio asks about every 5 seconds, so a finished result is picked up soon. When an answer fails, or the machine does not know the run, the Studio waits a full minute before it asks again. Failed answers are counted, and enough of them stop new work to that machine for a while, so a short network fault must not add up faster than before. A run that has passed its time limit is also asked only once a minute, because there a single failed answer can end it.

**What happens when things go wrong.** If the Mini goes quiet, restarts, or takes too long, the Studio takes the pull request back after a set time and runs it itself. Each pull request is tried on the Mini at most twice. If the Mini keeps failing, the Studio stops using it for 30 minutes and raises one alert. If the Mini had only gone quiet, the Studio keeps asking and uses it again as soon as it answers. The Studio never waits for the Mini before starting its own next run.

A pull request that cannot be combined with the current main branch is that pull request's problem. The Studio still records the conflict and keeps the merge blocked, but it no longer treats the conflict as proof that the Mini is broken. This keeps a healthy test machine available for other pull requests.

When an Instar update is waiting for a test run to finish, both machines wait instead of starting another run. This lets the update complete without another test holding it back.

**When the Mini has to take over (added 26 December 2026).** If the Studio is away, the Mini becomes the machine in charge. Until now it could answer messages but could not test or merge, because the program asked for a folder that only the Studio has, and never used that folder. Now a machine without it may run the line when two things are true: it was in charge when its server started, and it has a list of test machines to hand work to. While the Studio is in charge, the Mini stays the plain helper it was. When the machine in charge changes, each server restarts once and picks up its new role. Before every merge a machine asks again whether it is in charge at that moment, so two machines never merge at once.

**What this does not do.** It doesn't test several pull requests together in one run ("batching"). The review showed that, done simply, batching could let untested code onto main, and it would only speed things up by about 20% at today's pass rate.

**Trust, stated plainly.** The Mini is treated like the Studio: if someone took over the Mini, they could fake a passing result, just as they could if they took over the Studio. That is the same trust that already covers all of the operator's machines.

What you need to decide: nothing to turn this on; it ships switched off and I turn it on once it's merged. The only open question is whether to drop batching.

The coordinator reads `monitoring.localVerify.queueCap` live. It accepts integers from 10 through 30 and defaults to 10. Lowering the limit slows new admissions while the existing queue drains. Entries already admitted stay eligible for restoration after a restart.

**Added on 30 December 2026.** One detail has changed since this was written. If a helper answers "I don't know this test", for example after a restart, its test is no longer taken back after two minutes, and this no longer counts as a fault of the helper. The coordinator asks twice, tells the helper to cancel, and checks that the helper's place is really empty. Only then does it take the test back. This change has been on main since 29 December 2026 (#5688).
