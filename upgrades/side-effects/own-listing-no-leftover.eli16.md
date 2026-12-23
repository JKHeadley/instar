# The leftover check no longer mistakes its own listing for a leftover

Before a change goes live, it is tested as a whole. That takes about twenty minutes. Some steps start a small program of their own. When it ends, the test program looks at the list of running processes to make sure nothing was left behind.

The list is made by a system tool called ps, and ps appears in its own list. The test program ignores that one entry by its name, "ps". On a Mac, ps can write a name in brackets, "(ps)", when it cannot read the details of a process. The test program did not know that form, so its own listing could look like a leftover.

Two full test runs were lost to this check on 20 and 21 December. On 22 December the check reported a leftover in a test that starts nothing that could stay. The listing itself is the only thing we know of that could still be there. That it was the listing is our best explanation, not a proven one: in about 3,000 listings on a calm machine the name was always right.

The change therefore does two things. The bracketed name now counts as the listing itself, if this program started it. And if something is left over, the result says its name. If the explanation is wrong, the next failure tells us what it was.

A real leftover is still refused, exactly as before.
