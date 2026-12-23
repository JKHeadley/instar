When you send a message to a running agent, the server puts your words into the terminal where that agent works. It also keeps a copy of the first message while a session starts. Those two versions need to agree so the server can tell whether your message arrived.

This update corrects how the existing text cleaner handles a small part of that handoff. You can still write in your usual language, include emoji, and paste a message with several lines. You do not have to resend earlier messages or change any settings. The update applies when the server prepares new text for a session.

The checks use sample messages on a local machine. They compare the words prepared for the terminal with the words the test expects. They also check that preparing a message a second time gives the same result and that a simulated terminal gets one request to type the text. These checks do not show what an agent read in a live session. The server still checks who may send a message and where it goes.
