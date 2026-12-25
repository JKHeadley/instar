# The waiting room with a door that only opened at the wrong moment

Imagine a doctor with one treatment room and a small waiting room. When a patient leaves the treatment room, the assistant looks into the waiting room and calls the next one. That is a good rule on a normal day.

But there is a second rule: nobody goes in while the floor is wet. And the floor is always wettest just after a patient has left, because then it is being cleaned. So the assistant opens the door, sees the wet floor, and says: "Please go on waiting." Then she closes the door.

Now comes the mistake. She opens the door again only when the next patient leaves. But there is no next patient, the treatment room is empty. The floor dries, the room is free, and the person in the waiting room sits there for hours.

Our program had the same mistake. Scheduled jobs wait in a queue when too many run at once. The program looked at the queue when a session ended. At that moment the memory of the machine is often still full, so the waiting job was held back. After that nothing looked at the queue again, until some other session happened to end.

The repair is small. The program already looks every five minutes whether the queue is stuck. So far it only wrote a line in the log if it was. Now it also tries the first waiting job, once.

All rules stay. If the memory is still short, the job goes on waiting. If too many jobs run, it goes on waiting. If jobs are paused, nothing starts. And one waiting job is started only once, because it leaves the queue when it is called.

For the user this means: a job that had to wait starts within about five minutes after there is room for it. If something is wrong with this, we take the change back in one step; nothing is stored.
