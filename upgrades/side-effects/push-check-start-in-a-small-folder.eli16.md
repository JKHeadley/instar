# The Start Of The Check Before A Push Is Tested In A Small Folder

Before a change leaves our computer, a script looks at it. One of our tests only wanted to know whether this script starts at all, or whether it breaks down at once, for example because a part of it is missing.

To find that out, the test ran the script over our whole program. The script then did all its work, and part of that work is to read every source file twice. That took 47 seconds of computing, in every full test run, many times a day. The answer of all this work was thrown away. The test only looked whether the script had crashed.

The other tests of the same script use a small practice folder with a handful of files. There the script needs a moment. Now this test does the same.

It also looks more closely than before. The old test was content with any end of the script, good or bad, as long as three certain words did not appear. The new one expects exactly the end that is right for the practice folder: the script says which note is missing and prints its closing sentence. If a part of the script is missing, it never gets that far, and the test fails. We tried that by taking a part away. Most of its neighbours noticed it too.

The long reading of all files still happens where it belongs: in the check of our rules, which runs in every full test and before every push.

The script itself is not changed, so nobody will notice anything.
