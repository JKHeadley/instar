# Test waits stop racing the machine's load (plain-English overview)

**Change class:** correction — corrects: observed: #4719 (head 9c0c0b22) failed on 14 Dec 2026 at tests/unit/console-chats-page.test.ts:486, "expected 1 to be 2", because a wait loop counted fake-clock steps while the retried request it waited for needs a real device signature; on a loaded Studio the loop ended first — surface: unit test waits only

A test for the Conversations page sends a message, gets "still working" back, and checks that the page asks again exactly once. This morning the test was sped up with a pretend clock. One of its waits still counted pretend-clock ticks, and those ticks now pass almost instantly, while the second request needs real work (signing it) that takes longer when the machine is busy. On a busy machine the wait gave up before the second request existed, and the test failed although nothing was broken. The waits now keep ticking the pretend clock but give up only after ten real seconds. The same kind of wait was fixed in a second test file, and five other files sped up the same way were read and found safe.

## Seen before

- **Searched:** the change that sped these tests up.
- **Found:** 2026-12-14, the speed-up itself.
- **Differs:** that made the tests fast; this keeps them right when the machine is busy.
