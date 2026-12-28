# A pairing invitation always gets its button

## What Changed

Before: the invitation appeared without a button, and nobody heard of it. After: the button "It's one of my agents" stands under every invitation. If it cannot be sent after three tries, the session that posted the invitation is told. For the Approve and Finish questions the topic gets one plain line that says what to do instead; after a failed Approve question it answers the message in which the owner sent the invitation, so the quiet mode of the chat does not keep it back.

## What to Tell Your User

When I post a pairing invitation for you, the button under it now always appears. If I cannot send a pairing question, I try again and then say so.

## Summary of New Capabilities

None. This is a correction.

## Evidence

When the agent posts a pairing invitation, a second message with the button "It's one of my agents" follows at once. It was sent while the first message was still being handled, so the check for double messages compared the text of the first message, found it already sent, and held the button. The owner never saw it and nobody was told. Even without that, the sentence above the button is the same for every invitation, so a second invitation within 15 minutes would have lost its button too. Extended: tests/integration/pairing-invite-telegram-routes.test.ts (through the real routes and the real quiet rule: when the Approve buttons fail for good, the last line is shown), tests/integration/dedup-held-not-delivered.test.ts (the real reply route and the real check for double messages: an invitation gets its button, a second one too, the same question twice is sent once), tests/unit/threadline/PairingInviteTelegram-notices.test.ts (repetition, the word after the last try, no further try once a question is over or was asked anew, the same forwarded message twice) and tests/e2e/threadline/pairing-handshake-production-path.test.ts (the real server repeats the same button and tells the session that posted the invitation). With the change and the next change to the same part on top of it, joined with main of 2026-12-28, no case fails: 289 test files with 4479 cases on GitHub's machines, and the 8 files that need a Mac on a Mac. Three speech cases were skipped, as on every machine of ours. Without the change nine cases fail, each at its own check. The case that a question which is over is not sent again cannot fail without the change, because nothing was sent again before; it fails on the first version of this change, as does the case of a question asked anew. Types of the whole program are green, and all 58 lint steps passed. Only the connection to Telegram is replaced in the tests. No real pairing was used. If the server stops between two tries, the repetition is lost; the next accepted invitation then brings the ordinary Finish question. The plain line after a failed Finish question answers no message of the owner, so the quiet mode can keep it back; this was not seen, and the question itself is still open on the dashboard.
