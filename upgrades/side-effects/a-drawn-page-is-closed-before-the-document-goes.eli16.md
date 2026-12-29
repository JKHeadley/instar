# A page that a test drew is closed before the document goes

Many tests of this program draw a page of the dashboard in a pretended browser, look at it, and then clear everything away for the next test.

Some pages fetch an answer or redraw themselves a moment later. In three test files the clearing away came first and the answer came afterwards. The page then wanted to draw, but there was no document any more. The test program calls that an error of the whole run. So a run of more than half an hour could be red although every single test was good, and it had to run once more. That happened on 28 December 2026.

Now a small helper ends such a test in the right order. First it closes the page. Then everything the page had already begun gets its turn. Only then does the document go. If a test opens a second page, the first one is closed.

Nothing is hidden: an error that happens while a test runs is reported as before. No test is left out, and the program itself does not change. Two new cases fail if the old order ever comes back.