# A note that slips in while the box is thrown away

Our server keeps a small notebook. In it stands which request it was answering, so that we can see later what it was doing when it got stuck. The server puts this notebook into its folder in the background, so that a slow disk never holds it up.

One of our tests starts such a server in a folder of its own. At the end it empties the folder and throws it away. On a busy machine the notebook sometimes arrived just between the emptying and the throwing away. Then the computer said "this folder is not empty", and the test was called broken although every check in it had passed. That happened three times in three days.

This test never looks at the notebook. So it now tells its server not to keep one. That is a setting we already have.

Another test checks the notebook itself, and it stays as it is.
