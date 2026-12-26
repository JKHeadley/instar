# A conversation you stopped stays stopped until you write again

You can stop an agent with a short message. The session ends at once and you get a receipt.

The server also has a helper that looks every minute whether somebody wrote and got no answer because the session had died. If so, it starts the session again, so that no message is lost. That is useful after a crash.

But the helper did not know about stops. The stop message was the last thing a person had written, the session was gone, and the receipt is no answer of the agent. So the helper started the conversation again, within about a minute.

In the trial the new session read the stop and did not take up the work again. Nobody should have to rely on that.

Now the helper first asks the saved list of stops. A stop answers everything written before it. If you write something new afterwards, the conversation starts as usual. If a session dies without a stop, it is still brought back.

To undo the change, revert it.
