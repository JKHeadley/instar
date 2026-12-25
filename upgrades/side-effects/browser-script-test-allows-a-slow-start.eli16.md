# The test of the browser script no longer fails when a program starts slowly

We have a small script that talks to a browser. When the browser does not answer, the script prints an error. If it can find out that the screen is locked, it adds that remark, because a locked screen is often the reason.

To find that out, the script starts three small programs. It gives each one three seconds. If one takes longer, the script leaves the remark out, so that nobody has to wait for it. That is right for a person who wants to see the error.

A test checks that the remark appears. On 25 December 2026 our test machine was so busy that one of these programs needed more than three seconds. The script did what it should and left the remark out. The test took that for a fault, and a whole run was lost. The change that was being tested had nothing to do with it.

Now the test gives the three programs thirty seconds each. The script itself stays as it is. The test still notices real faults: we gave it a wrong folder and a wrong way of passing the key, and it failed both times, as it should. On a quiet machine it is just as fast as before.
