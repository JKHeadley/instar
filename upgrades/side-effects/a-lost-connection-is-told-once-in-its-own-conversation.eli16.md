# When a session loses its connection, you hear it where you wait

The agent works in sessions. Each one talks to the model over the internet. Now and then that connection breaks, and usually it comes back by itself within a minute.

A watch in the program looks for this. When a session shows that its connection was lost, the watch nudges it: after one, five, fifteen and thirty minutes. When nothing helped, it used to write a notice into a common system topic. Whoever was waiting for an answer in the conversation itself saw nothing there.

Now, when nothing helped, one line appears in that conversation: "I lost my connection about 55 minutes ago and couldn't get it back. Until that's repaired, answers here may be late or missing." When the session works again, it says "I'm back."

You get this once for each case, never at night, and never for a session that has no conversation. At night the line waits until eight in the morning, and it does not come at all if the session is back by then.