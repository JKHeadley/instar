# The timers of a test page end with the page

The dashboard is made of pages. A page often sets small timers, for example to look again in a moment whether something has changed. When you close a page in a browser, the browser ends its timers with it.

Our tests draw these pages without a real browser. A test puts a small imitation of a page in place, tries something, and takes the page away again. The timers, however, belong to the test program and not to the page. They went on running. When one of them went off a moment later, it looked for a page that was no longer there. That error belonged to no case, so the whole test run counted as failed, although everything in it had passed.

Now the setup file that every test loads does what a browser does. It remembers the timers that start while a page is in place, and ends them once the page is gone. A page that stays for the next case keeps its timers. A timer that has nothing to do with a page is left alone.

Nobody has to remember this when writing a new page test. Two things are not covered: an answer that arrives late, for which there is another shared step, and nine files that keep one page until their very end.

Nothing changes in the dashboard, and no existing test was changed.