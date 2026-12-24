# Tests that do not fail just because the computer is busy

**Change class:** no-behaviour-change — tests only: steadier waits in nine test files, one browser per case in a tenth, one shared stand-in script in three more

These three changes touch test files only and are tested together. They take away waits and starts that failed on a busy machine although the program was right. The program itself is not changed.

## Nine tests wait for the event, not for a fixed time

Before a change goes into the product, our machines run thousands of tests side by side. Many of these tests start a small program, send a request or wait for something to happen, and allow it a fixed time. On a quiet machine the answer comes in a fraction of a second. On a busy machine it can take many seconds, although nothing is wrong.

When that happens, the test is red, and the machine has to run the whole file again to find out that all is well. Between 16 and 24 December this happened once in each of nine test files. Every one was green on the second try, with the same code.

The nine tests were too strict. The shortest looked once, three hundredths of a second after an event; the longest allowed fifteen seconds. We already have a small helper that stretches such waits and still stays below the time limit of the whole test. Many other tests use it. Now these nine use it too, and two of them wait for the event itself instead of a fixed time.

A test that is quick stays quick, because it goes on as soon as the answer is there. If the answer never comes, the test is still red, at most one minute later.

What the tests check is the same as before, and nothing in the product changes.

## Two browser cases start one browser each

Some of our tests start a real Chrome browser, show it a small page and check that the program reads the page correctly. One case shows two pages, another one three. For every page the test closed the browser and started a new one.

On a busy machine such a new start sometimes did not come up within half a minute. The test was then red, and the whole file had to run again. This happened six times between 16 and 21 December. Every time it was a start directly after another browser had been closed in the same case.

We do not know why Chrome hangs at that moment. But the test does not need those starts at all. The program can already load another page in a browser that is open. So each of the two cases now starts one browser and loads its pages one after the other.

The pages are the same, and what is checked on each page is the same. The file also becomes a little faster, because three browser starts fall away.

If a browser does not start at the beginning of a case, the test is red as before. Nothing in the product changes.

## Three test files use the shared stand-in script

Many of our tests do not start a real program such as Codex or tmux. They write a tiny stand-in script and start that. A Mac checks every new program file once, before its first start, and it checks them one after the other. When many tests write such files at the same moment, some of them wait in a queue.

Our program waits only a few seconds for an answer. Three times in the last week the wait was longer, and a test turned red although nothing was wrong. A second try was green, but it costs about a minute.

Since 23 December there is a helper for this. It keeps one script that has been checked already, and gives each test a second name for it; the text of the test lies beside it. Three more files now use it. What they check stays the same.

We have not seen the queue itself at those three moments, so the reason is likely but not proven. We will see in the coming runs whether these files still need a second try.
