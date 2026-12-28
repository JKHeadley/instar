# A released package can be installed before npm lists it

When a new version of Instar is released, it goes to npm, the public shop for such packages. npm says "thank you, I have it" and then takes its time: often ten minutes, sometimes almost an hour, until it shows the version to anybody. A repair that is finished and tested waits all that time in front of a closed door.

Now the machine that makes the release also puts the very same package on a shelf of our own, together with a signed letter. The letter says: this file, made from this change, in this run, tried once, accepted by npm.

A machine of ours that wants the version takes both. It does not believe the letter just because it is there. It checks the signature, and it asks the code host itself which run made the version and from which change. Only if everything fits, down to the last byte, is the file opened and installed.

If anything is missing, the machine waits for npm as it always did. If something does not fit, it installs nothing and says so. And when npm shows the version later, the two files can be compared.

To undo the change, revert it.
