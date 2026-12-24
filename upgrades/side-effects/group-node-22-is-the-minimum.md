# Side-Effects Review — Node 22 is the minimum, and the checks run on Node 22 and 24

**Version / slug:** `group-node-22-is-the-minimum`

**Change class:** correction — corrects: observed: 24 test processes ended without a word on GitHub between 10 and 23 December 2026, all on Node 20.20.2 and none on Node 22 — surface: the Node versions the checks run on and the lowest version a new install accepts

## Three questions

1. **Harm removed, and how often:** 24 test processes ended without a word between 10 and 23 December 2026, all on Node 20: 18 in about 816 test parts on Node 20, none in about 572 on Node 22. Seven checks of main since 21 December were hit. Node 20 has had no support from its makers since 30 April 2026.
2. **Smallest change:** numbers only: the unit tests run on 22 and 24 instead of 20 and 22, the integration and end-to-end tests on 22 instead of 20, and the lowest accepted version is 22.13 in the package, the installer and three start checks. The number of test parts stays at eight.
3. **Left out on purpose:** the cause inside Node 20, which nobody has to find for a version without support; the jobs that only package, lint or publish (none of them was hit), among them the coverage job, which a check of its own holds at 20; and the three small packages under packages/, which have their own minimum.

## What is known and what is inferred

- Counted: 24 ended processes, all on Node 20.20.2. Each cost exactly one test file, and the four read in detail start real agent servers.
- Not known: the cause. No signal and no memory message is in the logs.
- Tried once on 23 December: npm 10.8.2 on Node 20.20.2 installs a package that asks for Node 22 and prints a warning. With npm's strict setting, which is off unless somebody turns it on, it refuses.
- Known from reports: in November and December 2026 no agent reported Node 20 to the feedback inbox; in June four did. An install that never reports is not seen there.
- Why 22.13 and not 22.0: the setup questions use a library that asks for 22.13 or newer within Node 22.

## What changes

- `.github/workflows/ci.yml`: unit tests on 22 and 24; integration and end-to-end tests on 22.
- `scripts/safe-merge.mjs`: the list of required check names follows, because the names carry the Node version.
- `package.json`, `package-lock.json`: "engines" asks for 22.13 or newer.
- `src/commands/install.ts`, `src/cli.ts`: a new install or setup on an older Node stops with the advice to install a newer one. It did the same below 20.12.
- The read-me and three pages of the website name the new minimum.

## 1. Over-block

A new install or setup on Node 20 or 22.0 to 22.12 is refused, with the advice to install a newer Node. An agent that is already running on Node 20 is not stopped and still gets its updates, with a warning in the log of npm.

## 2. Under-block

An agent that stays on Node 20 runs a version that is no longer tested. It could meet the same silent end of a process.

## 3. Level-of-abstraction fit

The versions stand in these files and nowhere else is a rule needed.

## 4. Signal vs authority compliance

The installer had this check already; only its number changes.

## 4b. Judgment-point check

No judgment: two version numbers are compared.

## 5. Interactions

The names of eight unit checks change on GitHub. Main requires only the local check by name, so no landing waits for an old name. Until this version is installed, the merge tool in use still knows the old names; it reads them only in the setting that uses the checks of GitHub, which is off.

## 6. External surfaces

The requirement on the website and in the read-me.

## 6b. Operator-surface quality

No operator surface: nothing the owner sees or taps changes.

## 6c. Delight the user

A new user starts on a version of Node that is still maintained.

The paragraph on the start page keeps its place, size and colour; only the version number changes, and at phone width it takes one line more. The one action, the command to copy, stays directly below it.

The after picture is the live page with that one sentence replaced, not a build of the site from this branch.

- Before: upgrades/side-effects/node-22-is-the-minimum-shots/start-before-390.png
- After: upgrades/side-effects/node-22-is-the-minimum-shots/start-after-390.png

## Self-action
unbounded-self-action: no new loop, timer or retry.

## Simplest robust route
simplestRobustRoute: this is it: the version that fails is the one nobody maintains any more.

## 7. Multi-machine posture
machine-local BY DESIGN: the same files for every machine; the agents on our own three machines looked at run on Node 24.14.1.

## Team posture
No person's content is stored or shown.

## 8. Rollback cost
Revert the commit. Nothing is stored.

## Seen before

- **Searched:** the logs of all failed test jobs on GitHub since 19 December, a list of all such endings since 10 December, the open pull requests, and every place in the source that names a lowest Node version
- **Found:** five places with the number 20.12, and an open pull request that repairs one test for Node 20
- **Differs:** that repair keeps Node 20; it is not needed after this change.

## Second-pass review

**Reviewer:** Ladder Operations (non-author). Asked for on 2026-12-23; the answer is recorded in the pull request's description.

Looked at start-before-390.png and start-after-390.png on 2026-12-24. The reviewer's words:

"Concur. In start-before-390.png the sentence reads 'Node.js 20 or later' on four lines, in start-after-390.png 'Node.js 22.13 or later' on five. Heading, colours, the command box and the Quick Start link are unchanged and nothing overlaps or is cut; the box only grows by one line. The after picture is the live page with that one sentence replaced, not a build of the site from this branch."
