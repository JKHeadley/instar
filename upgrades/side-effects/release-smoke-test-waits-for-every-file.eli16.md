# The release smoke test waits until npm can serve every file

After each release, a small test does what a new user would do: it installs the new version from npm, the public shelf for such packages, and checks that it starts. If the version is broken, the test turns red.

In the last days it turned red eight times although nothing was broken. All eight releases passed when somebody started the test again.

The reason was time. npm does not have a new version ready at once. It usually takes about twelve minutes. Sometimes it takes 55.

The test handled that badly in two ways. It stopped waiting after 45 minutes. And it only waited until npm had the version on its list. The files themselves can come a little later, and then the one try at installing failed.

Now the test simply tries to install, again and again, until it works. It starts new tries for 75 minutes. It only tries again when npm says that something is not there yet, or when the connection breaks. Any other error still turns it red at once.

What this costs: if a release really never arrives at npm, we hear of it after 75 minutes, at worst 90, and not after 45. Nothing else waits for this test. The next release and the next change go on as before.

What stays possible: if npm one day needs longer than 75 minutes, the test will be red again. It then says what npm answered.
