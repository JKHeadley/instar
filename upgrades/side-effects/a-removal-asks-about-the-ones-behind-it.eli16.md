# Removing a machine pauses those known only through it, until you answer

**Change class:** correction — corrects: observed: Reading the code on 30 December 2026 showed that removing a machine only printed the names of the machines it had introduced; they stayed active and the owner was never asked about them.; On 30 December 2026 a whole test run was green only because two cases got a second try, although nothing was broken. — surface: removing a machine and two test files of the project

These two small changes share no file and are tested together.

An agent can run on several computers, and one of them can introduce others. When you remove a computer for good, those it introduced are now paused and nothing on them is deleted. The Machines page and Needs you ask you for each one: Keep or Remove. You answer with your PIN. Computers you paired yourself are not touched, and replacing an old computer with a new one pauses nobody.

Two tests looked at their result after a fixed moment. When the computer stood still just then, they reported a fault that was not there. Now they wait for the result itself and give up only when it does not come at all. The program keeps its own short limit, and a new case checks that.

To undo both, revert the change.

## When you remove a machine, the machines known only through it wait for your answer

Lena is new in the climbing club. Nobody at the desk knows her, but Tom brought her along, so she got a key to the hall. Later she brought her cousin Paul, and he got a key as well.

Then the head of the club says: "Tom is no longer a member." The desk takes Tom's key back. Until now that was all. Somebody muttered "Lena and Paul came through Tom", and the piece of paper went into the bin.

Now the desk does one more thing. It asks Lena and Paul to take a seat for a moment. Their lockers stay locked and full, nobody touches their things. Then it asks the head of the club: "Keep Lena? Keep Paul?"

If the answer for Lena is yes, she gets her key back. Paul stays in his seat, because nobody has said anything about him yet. And if Tom comes back one day, that says nothing about the two of them either.

Mara also knows Tom, but she signed up at the desk herself. She just goes on climbing.

To undo the change, revert it.

## Two tests wait for the event itself

Before a change goes out, all tests run once. Sometimes the computer that runs them stands still for part of a second, because many things happen at once. Most tests do not mind. Two of them did.

The first one checks how messages travel between agents. It sent a message, waited three tenths of a second and then looked whether it had arrived. If the computer stood still in just that moment, the time was over before the message could be read, and the test said that it was missing. Now the test waits until the message is there, and gives up only when it does not come for a long time.

The second one asks a small stand-in program for a list. The product gives the real program 2.5 seconds, and then goes on without the list. That is right for a person who waits for a page. In the test it meant that a slow start of the stand-in looked like a fault. The test now gives it more time. The product keeps its 2.5 seconds, and a new case checks that the program does not get less.

On 30 December 2026 both tests needed a second try in the same run. After such a run the next restart has to check the whole main version again, which takes more than half an hour.

No case is dropped, and none is less strict.
