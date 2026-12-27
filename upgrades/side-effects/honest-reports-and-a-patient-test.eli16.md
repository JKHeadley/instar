# A filed report no longer reads as sent and a test waits for a slow disk

**Change class:** correction — corrects: observed: since 4 December 2026 ten reports of one regular review in a row were only filed, and the script called each of them sent; on 27 December 2026 a test run of a change was red with "expected null to be 6", although that change had no part in it — surface: the line an agent reads after it handed over a report and one test of the health page

These two small changes share no file and are tested together.

Automated reports are often put in a feed instead of the chat, so that the chat stays calm. The program that hands over a report called that "sent". Now it says: filed, not delivered, and why.

A test waited ten seconds for the first number of the health page, so two slow reads in a row were enough to fail it. It now waits up to thirty seconds and goes on at once when the number is there.

To undo both, revert the change.

## A report that was only filed no longer reads as sent

An agent's automated reports do not all go to the person's chat. By default they are put in a feed the person can open, so the chat stays calm. That is intended.

But the little program that hands over a report did not tell the agent about it. It is like a post office that puts a letter on the shelf for collection and gives the sender a receipt saying "delivered". The sender goes home content. The other person never hears of the letter.

The post office knew better all along: the word "shelf" stood on the back of the receipt. Nobody turned it over.

Now the program turns it over. It says: filed, not delivered, and why. The agent can then report the truth, and does not send the same report again, because a second one would land on the same shelf.

Nothing else changes. The same reports go to the chat as before, and the same ones go to the feed.

To undo the change, revert it.

## A test of the health page waits for more than two samples

The agent has a health page. Among other things it shows how often scheduled jobs have failed in a row. To find that out, it reads a small file for each job. If a read takes longer than a second, the page does not wait for it: it answers without the number and tries again five seconds later. For a person that is right, because the page always answers quickly.

One test starts a real server and waits until the number appears. It waited ten seconds. In ten seconds the page tries only twice. If the machine is busy and both reads are slow, the time is over and the test fails, although nothing is broken.

On 27 December this test failed once, in the run of a change that has nothing to do with it. The message fits: the number was still missing after ten seconds. Nobody measured how long the reads took in that run, so slow reads are the likely cause and not a proven one. A trial with reads that are slow on purpose fails with the same message.

Now the test waits up to thirty seconds, which gives the page several more tries. When the number is there, the test goes on at once, so a normal run is as fast as before. If the number never comes, the test still fails. The agent itself does not change.
