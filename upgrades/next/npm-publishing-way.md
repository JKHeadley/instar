# npm publishing way: one setting says which releases go to npm without a stored key

## What Changed

New versions can go to npm without a stored key, once this is switched on for the repository. Until then releases work as before.

## What to Tell Your User

Nothing changes for you. New versions reach you in the same way, and nothing has to be set on your side.

## Summary of New Capabilities

Releases can go to npm over its own connection instead of a stored key, switched by one repository variable.

## Evidence

The script reads one variable and starts no other program, so it adds no wait to a release. In a trial on 31 December 2026 the real npm 11.11.0 published an invented package to an invented registry on the same computer. With an accepted connection it used the short-lived key it got for it. With a refused connection and no key it stopped and sent nothing. With a refused connection and a key left in, it published with that key and said nothing about it. The cases run the text of the real publishing steps with a stand-in npm that writes down which key it was given. For every value of the variable and for both releases they check that npm is called once, and with or without the key as the table says. An unknown value stops both releases before npm is called. A step on the way without a key stops when it finds one. A candidate that starts by itself while ordinary releases are held is checked too. No case sends anything to npm.
