# The dangerous-command guard stops saying "yes" when it can't see the command — plain-English overview

## What this is

Every instar agent has a safety guard that looks at each shell command before it runs. It blocks the dangerous ones,
like deleting folders, wiping a git branch, or merging a pull request whose tests are failing. This change fixes a
weakness: when the guard could not read or check a command, it let the command through instead of stopping it.

The guard distinguishes saving a command example in a file from asking the shell to run it. If two fields in the same request give different commands, the guard stops the request before deciding which tool will handle it.

## What already exists

The guard has run on every agent for months. It has two modes:

- **Level 1**, the default, simply blocks risky commands.
- **Level 2**, for more autonomous agents, asks the agent to think twice and then lets it decide.

It also has a special rule for merging pull requests: it looks up the pull request's test results and refuses the
merge if any of them are red.

## What was wrong

A check of our safety scripts on 7 December found four ways the guard quietly said "yes":

1. **It couldn't read the command.** If the message describing the command arrived garbled, or didn't arrive at all,
   the guard saw an empty command, found nothing dangerous in it, and allowed it.
2. **The safety setting was odd.** If the setting held something other than a plain number (for example, it was left
   empty), the guard's comparison broke, and it fell into the more relaxed level-2 path.
3. **Level 2 skipped later rules.** In level 2 the guard stopped checking after its first match. So a command that
   combined something risky with a pull-request merge never reached the merge rule.
4. **The merge rule had holes.** It allowed the merge when it couldn't fetch the test results. It missed the pull
   request number when the number came after other options. It treated the word "--auto" anywhere in the command as
   safe. And because of a small pattern mistake, it never noticed a merge written after a semicolon or "&&" at all.

## What changes

- If the guard can't read the command, it now blocks it and says plainly that it couldn't read it.
- Only an exact "2" in the safety setting means level 2. Anything else means the stricter level 1.
- In level 2 the guard now runs every rule first and asks its "think twice" question only at the end, so the merge
  rule always gets its turn.
- The merge rule now reads the command properly:
  - it finds the pull request number wherever it is;
  - "--auto" (let GitHub merge once the repository's required checks pass) still needs the pull request and repository
    named, and only covers its own merge;
  - it notices merges anywhere in a chain of commands;
  - it refuses whenever it can't read the test results.
  - it only lets through a merge written in the plain form, with the pull request number (or its full link) and the
    repository named, for example "gh pr merge 1234 -R owner/repo --squash";
  - it refuses a merge hidden inside another program (such as a "bash -c" string or "xargs"), one that changes
    settings first, or one that points at a different GitHub server;
  - it refuses "--admin", which skips the repository's protections; the safe-merge script and "--auto" remain;
  - a pull request with no tests at all now needs the "--auto" form of the merge.
- What it cannot see: a merge run from inside a script file, or one that slips in a new commit between the guard's
  check and the merge. Those limits are written down in the spec.

## Safeguards

- Nothing new is blocked on a whim. Most new refusals happen because the guard could not check something. A few are
  new rules for merges (name the repository, do not skip protections, do not push and merge in one command), each
  because a merge could otherwise land something other than what was checked. Every message says what to do, and
  ordinary text that mentions "merge" (a pull-request title, a commit message) is not blocked.
- The guard is kept as three separate copies (new agents, updated agents, and a setup template), because they
  deliberately carry slightly different rules. All three are fixed, and one test file runs every case against each
  copy, so they cannot drift apart on these behaviours.
- Rolling back is just a normal update that restores the old text. No saved data changes.

## What you need to decide

Nothing new. This was ordered as part of the safety-script repairs, and it touches no settings anyone has to choose.
The agent approves this spec itself; no path here belongs to the owner's protected list.
