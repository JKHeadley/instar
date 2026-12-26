# A Reserve Machine Can Lead the Test Line

Several computers help us to test changes to our program. One of them is in charge: it keeps the queue, hands out the work and puts finished changes into the program. If this computer fails, another one takes over. We call it the reserve.

We practised this. The reserve took over and answered messages. But then we looked more closely and found a gap: it could not have put a single change into the program. Before the program lets a computer do that, it looks for a certain folder. Only the first computer has this folder. The reserve does not, so its program quietly built only the helper part.

The odd thing is that nobody needs the folder. The program only looked whether it was there, as a sign that this is the right kind of computer.

Now there is a second sign. A computer without the folder may be in charge if two things are true: it was in charge when its program started, and it has a list of computers to hand the tests to. A computer that takes over restarts its program once anyway, so the question is asked at the right moment.

As long as the first computer is in charge, nothing changes for the reserve. It stays the helper it was, and it starts nothing by itself.

What could go wrong? Two computers could put changes into the program at the same time. That is why every single step still asks who is in charge right now, just as before. The new sign alone allows nothing.
