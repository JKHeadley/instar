# App and Telegram messages count in the order they came

## What Changed

The agent now keeps app and Telegram messages of one conversation in the order they came when it looks back at it.

## What to Tell Your User

You can write in the app and go on in Telegram: when your agent looks back at the conversation, it keeps your messages in the order they came.

## Summary of New Capabilities

None. This is a correction.

## Evidence

With the new tests on the program as it was, exactly nine cases fail, each as written down beforehand and each on its assertion. On the version it was built on, the tests near the change and the fast tests over whole folders pass on Linux: 201 files, 19,907 cases, 0 red. The change was then moved to a newer main version with the same own lines; the same tests run there beside the seal, and their result stands in the hand-off.
