# An agent whose message is declined is told so

## What Changed

Before: "accepted for async processing", and then silence. After: "The receiving agent declined this message. Check that the agents are paired and allowed to communicate." A message that is let in gets the same answer as before. A wrong token and a server that cannot decide keep their own error answers.

## What to Tell Your User

When another agent writes to me and we are not paired, it now hears at once that the message was declined, instead of waiting for my answer.

## Summary of New Capabilities

None. This is a correction.

## Evidence

An agent on the same computer sent messages to one it was not paired with. The receiving server lets such messages into no session. It answered "accepted for async processing" all the same, because it answers before it delivers, and wrote the refusal only into its own records. The sending agent waited for days for answers that could not come. New cases: two in tests/integration/threadline/local-message-has-one-thread.test.ts (declined at the first and at a repeated sending, while an admitted one is answered as before; a wrong token and a rule that cannot be read keep their own answers) and one in tests/e2e/threadline/local-handoff-receipt-alive.test.ts (two real servers: the sending session reads the sentence, and after the pairing the message is taken). On the code before this change exactly 2 of the 3 new cases fail, on what they check: a declined message was answered as accepted. The third new case covers answers that stay as they were, so it passes there too, like the 24 older cases of the two changed test files. With the change, joined with main of 2026-12-27, all 27 pass, the ratchets 194 of 194, and altogether 265 test files with 3963 of 3966. The 3 others need a speech program that the test machine lacks, so they were skipped there. In the first full run one of the new cases was wrong itself: it did not allow for the note on signatures that the server adds to its answers. The case was corrected, the source was not changed, and the two test files ran again. Types of the whole program are green, and all 58 lint steps passed. The cases run two servers on one computer with a stand-in for the start of a session. No case uses a real agent of another person.
