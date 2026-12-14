# Checking the history of a delayed Telegram reply

When Telegram has to delay a reply, it stores the earliest time it can try again. This test moves a clock to one millisecond before that time and checks that nothing was sent or added to history. At the deadline, it checks that one formatted reply goes out and the original text appears once in history. Real delivery timing stays the same.
