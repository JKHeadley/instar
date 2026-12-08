# Keep Telegram's recovery diagnosis within its time limit

When Instar cannot tell whether Telegram received a message, it saves that uncertainty and asks a background model for a short explanation. The model can help an operator understand what to check. The saved delivery record determines whether Instar can retry or count a message as delivered.

The diagnosis already has thirty seconds to finish. The old timer stopped waiting for an answer, but could leave an expired request waiting for a turn in the shared model queue. Once a slot became free, that request could still start even though the answer was too late to record. Work already handed to a model could also continue after the diagnostic expired.

The repair sends one cancellation signal through the diagnostic, the queue, and the provider. An expired request leaves the queue before it can start. A request that has already started gets the same cancellation signal. The saved result is still marked unavailable if the deadline expires. If the next delivery stays uncertain, the existing outbox and receipt checks keep their authority. This change bounds how much background work the service does during a slowdown. It cannot guarantee a response from the model before the deadline.
