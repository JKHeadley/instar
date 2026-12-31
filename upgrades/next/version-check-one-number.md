<!-- bump: patch -->
## What Changed

`UpdateChecker.check()` ran `npm view instar version`, which fetches the registry's whole record of all versions (about 1.4 MB) to read one number. It now asks npm for its effective registry and, only when that is the public one, reads `latest` from the registry's short tag address (119 bytes). Another registry, a failed or slow answer, or a value that is not a plain `x.y.z` leads to `npm view` as before. Both steps share the fifteen seconds the look always had. The number is the same as before for the usual npm settings; an npm `tag` other than `latest` and a proxy set only in npm's settings are not followed by the short request.

## What to Tell Your User

Your computers fetch far less data when they look for a new version.

## Summary of New Capabilities

The look for a new version reads one number instead of the whole list of versions.

## Evidence

- 152 test files are green on GitHub's Linux, among them all 52 that name the part that looks for a new version: 20,178 cases. Four of the files also have cases for a Mac; those are green on GitHub's Mac: 55 cases.
- On the old code exactly the eleven new or changed cases fail.
- No case asks the real registry: every answer in them is invented.
- Asked by hand on 31 December 2026: the whole record is 1.4 MB on the wire, the short answer 119 bytes, and both name the same newest version.
- The function of this commit, run once by hand against the real registry: two questions, 126 bytes, no `npm view`, the same version as `npm view` names.
- The types of the whole program are green.
