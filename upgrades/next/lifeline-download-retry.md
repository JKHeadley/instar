<!-- bump: patch -->
## What Changed
When someone sends a photo or file in Telegram, the part of the agent that receives it now tries the download up to three times, a second and then two seconds apart, before giving up. Before, one network hiccup lost the file for good. A refusal from Telegram that a retry cannot fix (a not-found or a bad request) still stops at once. If every try fails, the file's Telegram reference is written to a small record in the agent's state folder, with the message and topic it came from, so the file can be fetched again later without asking the person to resend it. The bot's access key is never written there.

## What to Tell Your User
A photo or file you send me is much less likely to be lost to a brief network blip: I now try again before giving up, and if it still fails I keep what I need to fetch it again later instead of asking you to resend it.

## Summary of New Capabilities
No new capability. Photo and file downloads now retry, and a download that still fails leaves a record the agent can recover the file from.

## Evidence
On 11 Dec 2026 at 15:09 PT the owner sent a photo while asking for help with a screen. The lifeline log shows one "Failed to download photo: TypeError: fetch failed", with no second try. The message record kept no Telegram file reference, so the only way back was forwarding the message to get a fresh one. New unit tests check four things: a network failure is tried again and the second try succeeds; three failures give up; a Telegram 429 or 5xx is retried while another 4xx stops at once; and a final failure records the file id, message and topic, with any bot token in the error text removed.
