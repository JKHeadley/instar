# Checking when a delayed Telegram reply can be sent

When Telegram cannot accept a reply immediately, the message store records when to try again. The test used to wait about half a minute twice. Now the test and its storage worker share a clock. The test checks that the reply stays put one millisecond before it is due, then checks that it goes out exactly once with the original formatting. Real messages keep their usual retry schedule.
