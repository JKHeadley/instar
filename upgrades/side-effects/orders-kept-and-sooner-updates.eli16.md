# Codex sessions keep their orders, and other computers update sooner

**Change class:** capability — ladder: not applicable: the list is read from orders that already exist and goes with a text the session gets anyway, and both existing switches turn it off

These three small changes share no file and are tested together.

Long conversations are shortened now and then. A session that runs on Codex then gets a text that tells it where it was. The orders it still owed were missing in that text. Now they stand at its end, the next one first. If there are more than fit, or if one of your computers could not be asked, the list says so.

After a restart the server checks its daily totals one day at a time, so it can answer requests between the days. Daily totals can show their earlier values for a short time while the check runs. With the usual 30 days of records, the saved total of the day whose records begin to expire is kept.

When one of your computers gets a new version, the others follow it. Until now they waited for a public list to name the version, although our own signed package was already there. The first computer now says where to find it. The others still check the seal, the version and the origin before they install it.

To undo all three, revert the change.

## A Codex session sees its open orders after its conversation was shortened

Imagine a cook who works through a long evening. Now and then somebody clears the desk and leaves a card: this is the restaurant, this is the dish you are on. The cook reads the card and goes on.

But on the wall there was also a row of slips: table four at eight, the cake at nine. The card did not mention them. The cook finished the dish and did not know about the cake.

Now the slips are written at the bottom of the card, the next one first. If there are too many, the card says how many more hang on the wall. If a part of the wall could not be seen, the card says that too.

The slips stay on the wall as well. The card only shows how each one begins, so the cook goes to the wall and reads a slip whole before starting on it.

To undo the change, revert it.

## Repair daily usage totals one day at a time after restart

The server can answer requests between daily checks after a restart. You do not need to do anything. If you open a report straight away, it may still show an earlier total until the check reaches that day.

The report for a day counts the tokens used that day. The individual entries expire one at a time. When some of the entries were gone, restarting the server could replace a good daily total with the smaller sum of what remained. In a test with invented entries, a total of 240 fell to 180, then 120, then 40 as the server restarted at different hours. With the usual settings, the server now keeps the stored total for that day. It cannot recover amounts already lost when the entries expired.

The check starts with today and works backwards. It also checks how the agent's decisions were graded. A grade given later still counts toward the day of the decision. Closing the database cancels the next step. The next start checks recent days again.

To undo the change, revert it.

## A computer that follows takes a new version from the signed release

Imagine two shops that belong together. The first shop gets a new price list and tells the second: "I now use list 3060." The second shop wants the same list. Until now it went to the public library and waited until the library had put list 3060 on its shelf. That took a quarter of an hour, although the printer next door had the finished, sealed list ready long before.

The second shop even knew the way to the printer. It only lacked the order number, and without that number the printer cannot find the right list.

Now the first shop writes the order number beside its message. The second shop goes to the printer, looks at the seal, looks whether it really is list 3060, and takes it. If there is no number, or it cannot be read, it goes to the library as before.

Can somebody use a wrong number to slip in a false list? No. The number is only a hint where to look. The seal, the list's own number and its origin are checked at the printer as they always were. A wrong number ends with no list at all, and the shop tries again later.

There was one trap. The first shop signs its message, and an older second shop checks that signature over the lines it knows. A new line under the signature would look like a forgery to it, and it would stop following. So the number stands beside the signature and not under it. An older shop simply does not read it.

Nobody has to set anything. The two shops just agree a few minutes sooner.
