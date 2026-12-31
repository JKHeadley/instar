# A test counts only the threads of its own case

An agent reads its settings through a small helper, a so-called thread, that runs beside the main program. There is a test that checks when this helper ends: for example when the settings file changes, or half a minute after its start.

The test has several parts that run one after another. Each part starts a helper and counts how many helpers have ended. The answer must be exactly one.

All parts shared the same counter. When one part was over, its helper was told to end, but nobody waited until it really had. Usually that took no time at all. Now and then the helper ended a moment later, when the next part had already begun. Then the next part counted two ends instead of one and failed.

The program itself was right the whole time. But a failed test stops a change on its way, and somebody has to run everything again. It happened more than once within the first day.

Now every part has its own counter. A helper belongs to the part that started it. If it ends late, it is counted there, where nobody looks any more. The running part sees only its own helper.

The test is as strict as before. It still wants exactly one, and it does not wait any longer than it did.

To be sure, the late end was brought about on purpose. The old test fails with it, and the new one passes.

Nothing changes for people who use an agent.
