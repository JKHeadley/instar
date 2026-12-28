# The Test Of Kept Packages Knows What An Older Node Does

Our test runs can keep the translated form of toolboxes, so that the next run need not translate them again. This is a new helper and it is switched off.

It relies on something that only newer versions of Node can do. Node is the program that runs our tests. A newer Node finds a translation again even if the folder of the next run has another name. An older Node only finds it in the very same folder. It then simply translates again. That costs a moment and does no harm.

Our test for this helper did not know the difference. It always expected the newer behaviour. On our fastest machine this was right, because it has the newer Node. On a machine with the older one the test failed every time, and so it looked as if our main program was broken.

Now the test first looks at the version. With the newer Node it expects that the translation is used again. With the older one it expects that it is not used, and says so if that ever changes. Everything else is checked in the same way on both: a toolbox that has changed always runs in its new form, and a store that has grown too large starts empty.

We ran the test twenty times with each of the two versions. The program itself is not touched, so nobody will notice anything.
