# Reduce unnecessary requests for help and link to the Notifications feed

You may see fewer requests to restart a session the agent can resume itself. When disk warnings or extra notices are collected in the Notifications feed, the summary now includes a link if the agent knows the address. No settings need to change.

The review uses its existing model call. Adding the link requires no network request.

The reviewer gets one more fact about available controls. The message gate makes the same kinds of decisions as before. A model can still miss an unnecessary request. The notices keep their existing wording if the address is absent or fails to load. The agent gains no new control over sessions and the notification rules stay in place. The link opens the feed so you can read the original notices in one place.

To undo the change, revert it.
