# A page test closes every page it opened

The dashboard has a page for conversations. While it is open, it checks four times a second whether it is still the page in front of you and whether you are still signed in. When the page is closed, the check ends by itself.

A test opens this page many times in a small imitation of a browser. After each case it tidies up: it closes the page and takes the imitation away. One newer case opens two pages, and only the second was closed. The first one stayed open, and its check went on. When the check ran at a moment without the imitation browser, it asked for an address that was no longer there. That error belonged to no case, so the whole test run counted as failed, although everything in it had passed.

Now the test remembers every page it opens and closes all of them. The step that does this is shared with other page tests and lets late answers finish before it tidies up.

Nothing changes in the dashboard. The cases check the same as before.