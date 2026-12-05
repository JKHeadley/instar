# The locked-screen test build finishes instead of failing at the last step

To prove that Instar's remote desktop works on a locked Mac running a new macOS version, we make a special test build. A script copies the code to a scratch folder, compiles it, compiles the small Swift helper for both kinds of Mac processor, and finally packs everything into one installable file with `npm pack`.

That last step was broken. When npm packs a file it prints one line of notice for every file it puts in the package. This package has about eighteen thousand files, so npm prints about eighteen thousand lines. The script ran npm in a way that collected all of that text into a small memory buffer of one megabyte. The text did not fit, Node stopped the npm process with an error called ENOBUFS, and the whole build reported failure, even though every other part had already finished. No manifest was written, so the result could not be used.

We hit this today on the Mac mini during a booked build slot. Running the same build again with npm told to print only warnings worked, which confirmed the cause.

The fix lets npm's notice lines go straight to the screen or log, the way the rest of the build's output already does, and only keeps the one line that matters: the name of the packed file. It also gives that capture a larger buffer as a margin. A new test proves both sides: a child process that prints megabytes of notices and then a file name works with the new settings and fails with the old ones.

Nothing that runs inside an agent changes. This only affects the people and agents who make locked-screen test builds.
