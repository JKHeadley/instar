# Several Certified Releases in a Row No Longer Cut a Run

We test every change to our program for about ten minutes on a fast computer before it goes in. After a change goes in, a robot writes the new version number into the program. That is a small step of its own, and it changes nothing that we test.

If the version number moves while a test is running, the test goes on. But that was only true for one such step. When two changes went in shortly after each other, the robot made two steps, and at the second one the running test was stopped and began again from the start. This happened on 26 December and cost eight minutes.

Now the program looks at each step on the way. If every one of them only wrote a version number, and each is certified as such, the test goes on. If there is anything else among them, or a step without its certificate, the test is stopped as before.

What could go wrong? A test could go on although something real has changed. That is why each step is checked by itself, and why the check before a change goes in is not touched: it compares every single file once more.
