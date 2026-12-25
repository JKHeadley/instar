# Two lists show what is really there

**Change class:** correction — corrects: observed: on 25 December 2026 a machine that was restored from another one listed promises of that machine twice, most of them without any difference; on 25 December 2026 the overview of newer features showed required message receipts as waiting to go to everyone, although the code treats a missing setting as on — surface: the list of promises over all machines and one entry of the overview of newer features

These two small changes share no file and are tested together.

If one of your machines was once restored from another, many promises of that machine appeared twice in the common list. An exact copy is now shown once, and the original of the machine that made the promise stays. If the two records differ in anything, both stay visible. Nothing is deleted, and actions still go to the machine that made the promise.

Your agent keeps a list of its newer features and how far each one has come: off, on test agents, or on for everyone. The feature that answers important messages between agents with a receipt has been on for everyone since it was released, because the program treats a missing setting as on. The list could not see that and showed it as still waiting. It now says what is true, and a test keeps the list and the program in step.

To undo both, revert the change.

## A promise restored from another machine is shown once

Instar can run on several machines, and each keeps its own list of promises. For the common view, every machine sends its list to the others.

When a machine is rebuilt, it can be restored from another one. It then holds copies of that machine's promises in its own store, and it also receives the same promises from that machine itself. The common list showed both. It is like finding the same letter twice in your mail, once as the original and once as a photocopy: you start to wonder whether two things were promised.

On 25 December many promises stood in the list twice. Nearly all of these pairs were equal in every single field. Such an exact copy is now left out, and the original from its own machine stays.

The rule is narrow on purpose. If the two records differ in anything, even in a field that is added in the future, both stay visible, because then a person should see that they differ. A few pairs are of that kind. If the other machine has sent nothing, our copy stays, because it is all there is. Two machines that happen to use the same number for different promises are not touched.

No record is changed or deleted. An action on such a promise goes to the machine that made it, as before.

To undo the change, revert it.

## The feature overview shows required receipts as on for every agent

Your agent keeps a list of its newer features and how far each one has come. A feature starts switched off, then runs on test agents, and at last runs for everyone. A regular review reads this list and decides what may move up next.

One feature makes sure that an important message between two agents is answered with a receipt. It has been on for every agent since it was released. The program treats a missing setting as "on", and only an explicit "off" stops it. The list could not see that. It looks at the saved default settings, found none for this feature, and so concluded that it runs on test agents only. The review then spent time deciding on a move that had already happened.

The list already has a small field for exactly this case, and four other features use it. This change fills it in for the receipts and names the line of code that proves it. A test now checks both together: the program treats a missing setting as on, and the list says "on for everyone".

Thirty-eight other features that looked similar were read in the code too. Each of them is off, runs on test agents only, or only practises when its setting is missing, so the list is right about them and they stay as they are. Nothing about the receipts themselves changes, and nobody has to do anything.
