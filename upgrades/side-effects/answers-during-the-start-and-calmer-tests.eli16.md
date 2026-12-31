# A Windows computer answers during its start, and two repairs of the tests

**Change class:** correction — corrects: observed: on a Windows computer with remote desktop switched on, the server answered nothing for a long moment after every start of 30 December 2026; on 30 December 2026 a whole test run turned red, partly because one case of this file reached its limit of 90 seconds; every test file runs for every change, also when nothing it reads has changed — surface: the start of the server on a Windows computer with remote desktop and one test file of the project and the test runs of the project

These three small changes share no file and are tested together.

An agent on a Windows computer can offer remote desktop. For that its server installs a small helper at every start, and until now it answered nobody meanwhile. Now it goes on answering while the helper is installed. On other computers nothing changes.

One test plays through many situations of a server that is down. On a busy computer the programs it starts came up slowly, and a whole test run counted as failed. The limit is now there only for a real hang, and some situations need fewer starts. What the test checks stays the same.

The project runs all its tests for every change. To judge one day which of them a change really needs, somebody must know what each test reads. A test run can now write that down when it is asked to. No test is left out by it, and after the installation nothing is written until somebody switches it on.

To undo all three, revert the change.

## A Windows computer answers while its desktop helper installs

Mr. Bruno has a small bakery. Every morning a man comes and sharpens the bread knife.

Mr. Bruno used to stand beside him and stare at the knife until it was sharp. The phone rang, customers knocked on the door, and Mr. Bruno heard nothing. From outside it looked as if the shop were closed.

Now he still waits for the knife before he cuts the first loaf. But while the man is sharpening, he picks up the phone and calls to the customers: "Good morning, we are just opening!"

If the knife cannot be sharpened, everything is as before: there is no sliced bread that day, and Mr. Bruno says why. The bread itself is baked the same way, and the man with the grindstone needs just as long. Only the customers no longer stand in front of a silent shop.

To undo the change, revert it.

## The test of the outage notice allows for slow program starts

A small watchdog on each computer looks after the agents. When the server of an agent is down for three looks in a row, it asks a neighbour to tell the person. When the server is back, it says that too.

A test plays through 25 such situations. For each look it starts the whole watchdog script, more than a hundred times in all, and each start needs many small programs. On a quiet computer the file takes about half a minute. On 30 December 2026 programs started very slowly for some minutes. Every situation took much longer, one reached its time limit, and a whole test run was reported as failed although nothing was broken.

The situations say nothing about speed. So their time limit is now only there to end a real hang. Also, ten of them are about what happens after the notice. They no longer run the first two looks but lay down the notes that those looks leave behind. One situation still runs everything and checks that the notes are the real ones. That saves about one sixth of the time.

Nothing changes in the watchdog, and no situation is dropped.

## A test run can write down which files each test file reads

A cook wants to know which dishes must be tasted again when one jar on the shelf is swapped. Guessing from the recipe is risky, because some cooks reach for things that the recipe does not name.

So somebody stands beside each cook and writes down every jar that is opened, every jar that was looked for and not found, and every shelf that was looked over. Nothing about the cooking changes. If the cook calls somebody in from outside whose hands cannot be watched, the note says so: this dish must always be tasted again.

Later, two such notes and one swapped jar are laid side by side. A small program then says which dishes could have been skipped. For now nothing is skipped. We only want to see whether the notes are good enough to be trusted.

Whoever does not ask for the notes does not get anybody standing beside the stove. A kitchen can also say: only at night, when nobody is waiting for dinner.

To undo the change, revert it.
