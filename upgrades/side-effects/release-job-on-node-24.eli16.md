# The release job runs on a Node version the package supports

When a change of this program is ready for everybody, a job on a hosted computer builds the package and sends it to npm, the public place where people get it.

That job used Node 20 to do so. Node is the program that runs our code. Our own package says that it needs Node 22.13 or newer. So the package was built with a version it does not support. Nothing broke because of this, as far as we know, but nobody would notice in time if it did.

There is a second reason. The job proves to npm who it is with a stored key. npm also offers a way without a stored key: the job shows a proof that is made for this one run. That needs a newer npm than the one that comes with Node 20.

Now the job uses Node 24. Right after Node is set up, one short step looks at the version of npm. If it is too old, the job stops there and says so, before anything is installed or released.

The stored key stays for now. As long as nothing is set up on the side of npm, a release goes out exactly as before, with the key. Taking the key away is a later step and will be its own change.

The risk is that a release cannot be built on Node 24. So the first release after this change is watched. If it fails, one number goes back to 20.

To undo the change, revert it.
