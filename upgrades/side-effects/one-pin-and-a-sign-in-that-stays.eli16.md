# Everyday work cards need no second PIN, one refused read ends no sign-in, and a test no longer waits real seconds

**Change class:** correction — corrects: observed: on 26 December 2026 the test of the outage notice took 92 to 98 seconds in each full run on the test machine, partly because the watchdog script waits one real second before each reload; the dashboard asked for the PIN at every single work card although the owner had just signed in; on 26 December 2026, with the real page code and invented answers, one refused read on the maturation page removed the sign-in that all dashboard pages share, a late answer to an earlier sign-in ended the new one, and every unlock left one more refresh timer running — surface: the test runs the same script and the same cases without those waits and the work board of the dashboard and the maturation page of the dashboard

These three small changes are tested together.

A test plays through that a server is down and comes back. Each time the watchdog really waited a second. Now the test hands it a pretend clock that writes down the wait and says "done". Two cases also check that the watchdog still asks for its waits. On real computers nothing changes.

Until now the dashboard asked for your PIN at every single work card, even when you had just typed it. From now on one PIN is enough for 15 minutes: you can answer, approve, hold or close everyday cards one after the other. If you open the dashboard in the phone app after Face ID, everyday cards need no PIN. A card that sends something outside or costs money still asks for it, and one line tells you why.

When the agent refused one small thing on the maturation page, every open dashboard page asked for the PIN, and none said why. Now you stay where you are. When your sign-in has really ended, the page says so.

To undo all three, revert the change.

## The test of the outage notice no longer waits real seconds

We have a small program that watches whether an agent's server is still running. If the server is stuck, the program starts it again. Before each restart it waits one second, so that the old one can stop first.

A test plays this through many times: the server is down, comes back, goes down again. Each time the test started the real program, and each time it really sat there for that second. That added up, in a run that every single change has to wait for.

Now the test gives the program a pretend clock. When the program says "wait one second", the pretend clock writes "one second" on a list and says "done". The program does everything else exactly as before.

The list is also useful. In two of the cases the test now reads it and checks that the program asked for exactly three waits of one second, one before each restart. So if somebody removes the wait from the real program by mistake, the test turns red. Before, nobody would have noticed.

What could go wrong? If a case depended on real time passing, it could behave differently. All cases ran and passed without the waits. On real computers nothing changes: there the program still waits its second.

## Everyday work cards need no second PIN

A child has a tree house with a door. At the door sits a friendly guard who asks for the secret word. The child says it, and the guard opens.

Inside there are twenty small boxes. At each box stands another guard who asks: "What is the secret word?" The child has just said it at the door. Now the child says it twenty times, only to put away twenty marbles.

This change lets the guard at the door give the child a ribbon. For fifteen minutes the guards at the marble boxes look at the ribbon and nod. When the time is over, the ribbon is grey, and the child says the word once more.

One box is different. It holds the letters that leave the tree house, and the pocket money. The guard at that box still asks for the word, and says why: "What you do here goes outside."

And a ribbon that somebody painted at home is not nodded through. The guard sees it and sends the child back to the door.

To undo the change, revert it.

## One refused read no longer ends the sign-in of every open page

The maturation page shows how far new features have come. You unlock it with the same PIN as the rest of the dashboard, and one unlock counts for all pages.

That had a bad side. If the agent refused one small thing on this page, the page thought your sign-in was over. It threw the sign-in away, and every other dashboard page you had open was locked as well. All you saw was the box for the PIN, without a reason. If you unlocked it again, a late answer from before could lock everything once more.

Now the page looks at the reason, as the rest of the dashboard does. If only one thing was refused, you stay where you are. A list that is already there stays; if there is none yet, the page says that it could not read it. If your sign-in has really ended, it says that too, and asks for the PIN.

The page also refreshes itself every minute. Each time you unlocked it, one more refresh was started and the old one never stopped. Now there is always just one.

To undo the change, revert it.
