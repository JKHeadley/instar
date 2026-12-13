# The signature check gets its own small file — Plain-English Overview

## The problem

Before a change may merge, our own machines test it, and a pass is recorded as a "green". Each green is stamped with a fingerprint of the testing code that produced it. If the testing code changes, the fingerprint changes, and every green made under the old fingerprint stops counting. That is on purpose: a pass from a different tester is not the same pass.

The fingerprint is built by starting at the tester's main files and following every "this file uses that file" link. Every file reached goes into the fingerprint.

Two of the tester's files need one small function: "is this machine's signature on this message real?" They took it from a large file that also deals with machine identities, paired phones and app messages. Following the links, the fingerprint swallowed all of that. So whenever someone edited identity, pairing or app-message code, which has nothing to do with testing, the fingerprint changed and every waiting green was thrown away. On 9 December one such edit did exactly that.

## The fix

The function is tiny. It is handed a way to look up a machine's public key, and it asks the standard cryptography library whether the signature matches. It needs nothing else.

It now lives in its own file that uses only that standard library. The two tester files take it from there. The large file hands the same function on to everyone else who used to get it there, so nothing else in the codebase had to change.

## What changes for anyone

Nothing in how signatures are checked: the same check, the same three answers (good, bad, could not check). The fingerprint changes once when this ships, as it does for any change to the tester. After that, edits to identity, pairing and app-message code stop throwing away greens through this link.

One small file about attachments stays in the fingerprint, because the tester uses it directly for something else. It is also a file with no further links, so it pulls nothing in.

## How we know

New tests make real signing keys and check a good signature, a changed message, a signature from the wrong key, garbage signatures, a key lookup that fails and a key lookup that does not know the key. They also check that the old route and the new file give the same answer every time. The final proof is a before-and-after list of the files in the fingerprint, taken from the built code.
