# Side-Effects Review — Group: computers of one agent can prove their login to each other, and a build can be packed without the public store

**Version / slug:** `group-logins-between-computers-can-be-proven-and-builds-packed`

**Change class:** correction — corrects: observed: on 25 December 2026 no two machines of one agent could prove their login to each other, because each named the pairing by its own clock; on 26 December 2026 packing a development build was refused, because the label npm keeps for the newest version stood more than twenty versions behind the newest published one; on 26 December 2026 a joined run of other changes was red at one case for the Conversations page, although none of them had a part in it — surface: the login between the machines of one agent and the way to a build without publishing to npm and one test of the Conversations page

1. **Harm, one per member:** (1) Two machines of one agent prove their login only when both name the same pairing number. The number was the time each one wrote down by its own clock, so it was never the same. A message was also refused when the clock of its sender was a little ahead. (2) For the case that npm takes no releases there is a way to pack a build by itself. It first compares the source with the newest published version, but asked for a label that can stay behind, and so refused a source that was right. (3) A test run was red although the change it tested had no part in it. The test looked for a retry button that on a busy machine comes a moment later than the header it waited for. Seen once, on 26 December 2026.
2. **Smallest change:** (1) Each machine keeps its own time and signs the time of the other one back; both times together give the number. How long a message counts is measured on the clock of its sender. (2) The script asks npm for its list of versions and takes the newest ordinary one; test builds in the list do not count. (3) One wait and one comment in one test case.
3. **Left out:** (1) What else a proof contains, how often it is repeated, the list of machines, and recovery logins. (2) Why the label stays behind, and every other place that reads it. The check that both versions are equal stays. (3) No other case of the file, no change to the page and no longer limit for the whole case.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| Each machine signs the pairing time of the other one back, and both times together give the number that both ends name | group-logins-between-computers-can-be-proven-and-builds-packed.md | upgrades/side-effects/logins-between-computers-can-be-proven-and-builds-packed.eli16.md |
| The script that packs a development build takes the newest ordinary version from the list npm holds instead of the label npm keeps for it | group-logins-between-computers-can-be-proven-and-builds-packed.md | upgrades/side-effects/logins-between-computers-can-be-proven-and-builds-packed.eli16.md |
| One test case waits until the retry button is shown before it presses it; no product code | group-logins-between-computers-can-be-proven-and-builds-packed.md | upgrades/side-effects/logins-between-computers-can-be-proven-and-builds-packed.eli16.md |

The members share no file. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** each corrects one thing that was measured on real machines, refused in use or red without a cause of its own, and they are independent. One test run serves them, and each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; no member reads what another one writes.
- **Which setting removes it?** None is needed; a revert does.

## Side-effects questions

1. **Over-block:** A machine with the older version and one with this version do not prove their login to each other until both have it, as today. A source that is not the newest published version is still refused, as before.
2. **Under-block:** If only the other machine renewed the pairing and its message has not arrived yet, the earlier state goes on until it comes. If npm cannot be asked at all, the script still stops before the build. If the button never comes, the case still fails, after ten seconds.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** no member gains authority: who may log in and who may switch the login on stay as they are, and an older message now counts less than before. See docs/signal-vs-authority.md.
5. **Interactions:** none between the members; they share no file. The first message tells the other end what to sign and the second one carries it, at most two for each pair in a round. The pack script is started by hand and by the release for test builds; it reads nothing that another member writes. The wait stands before the test lets the list succeed, because afterwards the button might never appear.
6. **External surfaces:** the login between machines and the reason the status names when a pair is not proven; the pack command for development builds; nothing visible for the test of the Conversations page.
7. **Multi-machine posture:** for the login both computers need this version, each keeps its own pairing time and signs the other one back; a build is packed where the script is started.
8. **Rollback cost:** revert the commit, or one member's files. No migration; nothing new is stored.

## Framework generality

The login between computers, the pack script and the test of the Conversations page do not depend on the engine: claude-code, codex-cli and gemini-cli are treated alike.

## Self-action

unbounded-self-action: no timer or job is added.

## Tests

- The login between machines: 14 planned cases fail without the change. With it all 819 unit cases and all 25 integration cases of its own run pass; two complete instances with different times log in to each other over real SSH.
- The pack script: two files pass on a second machine, joined with main (22 cases), none left out; the 5 cases of a third file passed before one line of the test was repaired. Without the change exactly the one planned case of 15 in its test file fails. The test ends where the build would begin.
- The test of the Conversations page: with the signing of the list read slowed down on purpose, the old case fails and the new one passes.

## 6b. Operator-surface quality

No new text or button.

## 6c. Delight the user

The computers of an agent can prove their login to each other, a version can be built when the public store takes none, and a red test names a real fault.

No visible change: no rendered screen differs.

## Class-Closure Declaration

`unbounded-self-action`: closure guard, bounded, for the message exchange of the login. No new loop or timer. Two computers exchange at most two messages for each pair in a round, one more than before, and renew their keys in fewer cases. One test waits for a button before it presses it, for ten seconds at most.

## Seen before

- **Searched:** see each member's section, by its author (2026-12-26).
- **Found:** see each member's section.
- **Differs:** each correction stands in the one place where the gap was.

## Constitution check

Checked twice for the login between computers on 25 December 2026 and once for each of the two others on 26 December 2026, all four runs completed; every point is answered in the member's record: two runs for the login between machines, both completed, seven possible points in all, each answered in the record, one run for the pack script, 113 standards, three findings: two changed the test and the papers, one is answered in the record, one run for the test of the Conversations page, answered in the record.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

## Member: Two machines agree on the number of their pairing

- **Harm removed.** A login between two machines counts as proven only when both name the same pairing number. The number was the time at which each one wrote down the pairing, by its own clock. The times read on 25 December 2026 differ by milliseconds, for one pair by twelve hours, so none of these pairs could be proven. Behind it stood a second reason: a message was refused when the clock of its sender was ahead by more than the time it travelled, and between those machines the clocks were 24 and 88 milliseconds apart.
- **Smallest change.** Each machine keeps its own time, signs the time of the other one back, and both times together give the number. An answer that names an earlier time or an earlier start is not taken. How long a message counts is measured on the clock of its sender alone.
- **Left out on purpose.** What else a proof contains, how often it is repeated, the list of machines, and recovery logins.

### Over-block and under-block

A machine with the older version and one with this version do not understand each other. Until both have this version their pair stays unproven, as it is today: with the older version it is proven only if both clocks happened to show the same millisecond. If only the other machine renewed the pairing and its new message has not arrived yet, this machine cannot know it, and the earlier state goes on until the message comes. That is as before. A pairing renewed on this side is seen at once from the message in memory; after a restart it is seen when the other machine sends its next answer.

### Failure modes

The first message tells the other end what to sign, the second one carries it, so an exchange needs two. If they still do not match, for example because a pairing was renewed in between or the other end has the older version, nothing is installed, the status names the reason, and the next ordinary round asks again. A key that belongs to the same pairing stays.

### Class-Closure Declaration

`unbounded-self-action`: closure guard, bounded. The rounds run at the fixed interval as before, with at most two messages for each pair, also when a pair never agrees; after three failed checks a pair pauses for fifteen minutes, as before; and keys are renewed in fewer cases.

### Signal vs authority

No new decision and no new permission. See docs/signal-vs-authority.md.

### Multi-machine posture

This is about several machines. Each one keeps its own pairing time and nothing has to be copied between them. Both ends need this version before a pair can be proven.

### Team posture

There is no new permission.

### Rollback cost

Revert the commit. Nothing is stored differently.

### Seen before

- **Searched:** the change that brought the login between machines in, the ones that hardened it, the list of machines, and open changes that touch pairing or login keys.
- **Found:** the change that brought it in, which compares two local times, and the change with the list of machines, on which this one is built.
- **Differs:** none of them makes one number out of both times, and none compares a message with the present start of the machine it is meant for.

### Constitutional review

Two runs on this record on 25 December 2026, both completed, three and four possible findings. Three of them were right and changed the text.

- **Claims Carry Their Evidence and Its Limits.** Right. The text concluded from three pairing times read on one day that no pair was ever proven. It now says what was read: none of these pairs could be proven, and with the older version a pair is proven only if both clocks showed the same millisecond.
- **Verify the State, Not Its Symbol.** Right. The text called a mismatch after two messages a changed pairing. An older version at the other end does the same. The text names both now.
- **Judgment Within Floors (two messages, three failures, fifteen minutes).** Two is what the exchange needs: the first message tells the other end what to sign, the second one carries it. A third would only repeat the second; the next round does that anyway. The three failures and the pause of fifteen minutes are older than this change and stay as they are.
- **No Unbounded Loops; Capacity Safety.** The rounds are the feature's fixed interval, as before, with at most two messages for each pair. A pair that never agrees costs these two small messages for each round, stays visible in the status with its reason, and makes no new keys. The text says so now.
- **An Instar Agent Always Serves a Team.** The change is about machines of one agent, not about people. Who may read the status and who may switch the feature on is not touched.

### Second-pass review

**Reviewer:** Identity and Security Levels, which did not write the change (notes dca9e4a1 and e2f34191)

Read at heads a79218be and b4ae1703. Result: PASS for the code. The runs are read separately.

What the reading changed on the way, three versions in one evening:

1. Before any code: comparing only the other machine's last number is not enough, because a delayed message from the earlier pairing still carries it. Now each message must also name the present pairing time and start of the machine it is meant for.
2. After a restart the old key could have stayed usable although the pairing was new, because the comparison used only the memory. Now the held key itself is compared: number, generation and key.
3. Two messages signed in the same millisecond for different pairings: the later arrival could have undone the new pairing. Now the installed one stays.
4. A new key of this machine's own was made after any three failures. Now it is made only when the other end answered over SSH and refused the present one.

Known limit, written at the place in the code: a pairing renewed on this side while the other machine is away is seen from the message in memory; after a restart it is seen when the other machine sends its next answer.

Second reader: Ladder Operations (notes ad026a1f and e1064c50, PASS at head 4ce961a8), who read the whole difference and found one more reason why no pair could be proven:

5. A message was refused as expired when the sender's clock was ahead by more than the travelling time. The length is now measured on the sender's clock. The same rule stood a second time where admissions are taken over; both are repaired, with one case whose clock is two seconds ahead.

After a neighbouring change landed (a start no longer waits for the first round), the change was moved onto it. The source lines are the same. Ladder Operations read the changed test lines at head 87b84568 (note febb8024), Identity too (note e8b4d4c4): PASS; the cases now wait for the first round themselves, and no expected value changed.

### Framework generality

The change is framework-agnostic: it is about logins between computers and has no branch on claude-code, codex-cli or gemini-cli.

## Member: Packing a development build trusts the newest published version, not a label

Tier 1. Files: scripts/development-release.mjs, tests/unit/development-release-contract.test.ts, upgrades/next/emergency-pack.md (release note).

- **Harm removed.** The way for the case that npm refuses our releases was itself closed by npm's label.
- **Smallest change.** The one question to npm asks for the list of versions and takes the newest ordinary one.
- **Left out on purpose.** Why the label stays behind, and every other place that reads it. The equality check itself stays.

### Review

- **Over-block.** For some minutes after a landing main is one version ahead of npm; packing is refused then, as before. When npm takes no releases, nothing raises main's version, so this does not touch the case it is made for.
- **Under-block.** A main that carries an older version than npm's newest is still refused. Before, it was let through when it matched the label.
- **Level.** The check stays where it is, in the script that packs.
- **Signal and authority.** See docs/signal-vs-authority.md. An existing refusal compares with the right value; no new one.
- **Interactions.** `install` and `roll` do not ask this question. npm answers with a single text instead of a list when only one version exists; both are read.
- **External surfaces.** One reading request to npm, as before.
- **Multi-machine posture.** Machine-local by design: a build is packed on one machine and handed on.
- **Migration.** None.
- **What the test does not show.** It ends where the build would begin. A whole pack and an installation into a test agent are tried once on a machine of ours after this has landed.
- **Rollback.** Revert the commit.

### Seen before

- **Searched:** the history of the script, its tests and its two documents.
- **Found:** the script and the document that gives the reason for the check: the first later release must be newer than the development build.
- **Differs:** both speak of the published stable version; only the script read it from a label.

### Constitution check

One run on the full text, 113 standards, three findings.

- **Scrape/Parser Fixture Realness.** Right, and changed: the real answer of npm was read, and the stand-in now gives the same form, signed candidates included.
- **Bug-Fix Evidence Bar.** Right, and changed: the papers said the way works again; the test shows only that the check lets it through. The sentences now say that.
- **Judgment Within Floors.** It asks whether an older source could be allowed too. The equality check is older than this change and stays.

### Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author. Its verdict on the sealed commit is given with the hand-in.

## Member: A test of the Conversations page waits for the retry button before it presses it

### Three questions

1. **Harm removed, and how often:** a test run of another change was red although that change had no part in it. Seen once, on 26 December 2026, in a joined run of a group of other changes.
2. **Smallest change:** one wait and one comment in one test case.
3. **Left out on purpose:** no other case of the file, no change to the page, no longer limit for the whole case.

### What is known and what is inferred

- Known: the page builds the header of a conversation before the answer to its list read is recorded. That order is right for a person and stays.
- Known: only this case is changed; it is the only one seen to fail this way.

### What changes

- `tests/unit/console-chats-page.test.ts`: the case for a conversation opened from a link now waits until the page no longer hides the retry button, and only then lets the list succeed and presses the button.

### 1. Over-block

None: the case still fails if the button never appears, after ten seconds.

### 2. Under-block

None: every check of the case stays.

### 3. Level-of-abstraction fit

In the case itself. The page works as intended.

### 4. Signal vs authority compliance

No permission is touched.

### 4b. Judgment-point check

None.

### 5. Interactions

The wait stands before the test switches to the successful list. After the switch a list read started by the focus event can succeed first, and then the button would never appear.

### 6. External surfaces

None.

### 6b. Operator-surface quality

No operator surface: nothing the owner sees or taps changes.

### 6c. Delight the user

No visible change.

### Self-action
none.

### Simplest robust route
simplestRobustRoute: Required outcome: the case gives the same result whichever of the two comes first. The wider way, a longer pause, is out: it only moves the point where it breaks. Failure prevented: a red run for a change that is not the cause. Guard: a copy of the case in which the signature of the list read is slowed down fails without the wait and passes with it.

### 7. Multi-machine posture
machine-local BY DESIGN: Nothing is stored or shared between machines. Reason: test code only.

### Team posture
Who may see: unchanged. Who may act: unchanged.

### 8. Rollback cost
Revert the commit. Nothing is stored.

### Seen before

- **Searched:** this case, the page code it follows, the kept results of runs with this file
- **Found:** one unplanned failure at this line
- **Differs:** the earlier failure of another case in this file was a fault of the page and is repaired; this one is a fault of the test.

### Constitution check

run once on 26 December at 02:08, completed, 113 standards, one point. The code did not change after it.
- **Verify the State, Not Its Symbol** (the hidden mark of the button is not proof that a person can see it): right, and the wording is corrected. The case waits for the page to take the hidden mark away, which it does when it has recorded the failed list read. That is the state the case needs. The test page draws no layout, so it cannot and does not claim what a person sees.

### Second-pass review

**Reviewer:** Ladder Operations (non-author), verdict PASS on the code, by reading. 2026-12-26.
