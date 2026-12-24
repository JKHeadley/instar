# Side-Effects Review — Group: a lasting name, one log line, and a fresh passkey attempt

**Version / slug:** `group-a-lasting-name-one-log-line-and-a-fresh-passkey-attempt`

**Change class:** correction — corrects: observed: on 2026-12-24 a machine announced a throwaway tunnel name of 07:58 that no longer existed, although its lasting name answered, and the history sync of another machine with it failed about 100 times an hour; on 2026-12-24 one repeated line about sessions with an unknown command was 31 percent of one server's log, 9,476 times in 3 hours and 13 minutes — surface: the public address a machine announces to the other machines of its agent; server log, session liveness check

1. **Harm, one per member:** on 24 December 2026 one machine announced a throwaway tunnel name that was dead since 07:58, although its lasting name answered, and the history sync of another machine with it failed about 100 times an hour. On the same day one repeated log line was 31 percent of one server's log, 9,476 times in 3 hours and 13 minutes. A passkey test with a real Chrome needed a second try in two of three full runs that morning (08:42 and 09:05 PT), because Chrome left the clearing of its cache unanswered for 30 seconds; each cost about a minute, and one ordered a full check of main that nothing else asked for.
2. **Smallest change:** one condition in the function that picks the announced address; one existing line is written once for each session and program; one test file makes one fresh proof with a new Chrome after exactly that timeout, once per file, and writes it to a small log.
3. **Left out:** each member's own list is in its section below. Nothing was added for the grouping.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| A test makes one fresh proof with a new Chrome after one exact timeout, once per file | group-a-lasting-name-one-log-line-and-a-fresh-passkey-attempt.md | upgrades/side-effects/a-lasting-name-one-log-line-and-a-fresh-passkey-attempt.eli16.md |
| One condition: a throwaway name does not win over a lasting name served from outside the agent | group-a-lasting-name-one-log-line-and-a-fresh-passkey-attempt.md | upgrades/side-effects/a-lasting-name-one-log-line-and-a-fresh-passkey-attempt.eli16.md |
| The line is written once for each session and program; the verdict on the session is unchanged | group-a-lasting-name-one-log-line-and-a-fresh-passkey-attempt.md | upgrades/side-effects/a-lasting-name-one-log-line-and-a-fresh-passkey-attempt.eli16.md |

The three members share no file. Each was read alone by somebody other than its author. They are tested and landed together, so no version with only some of them exists.

## Decision points

- **Why together:** one test run serves all three. Each can be undone alone, because no file is shared.
- **What was screened:** the members' test lists on this head, and once the tests that read whole source folders.
- **Interactions between the members:** none. One picks the address a machine announces; one decides how often a line is written; one changes tests and no program.
- **Which setting removes it?** None.

## Framework generality

The address has no branch on claude-code, codex-cli or gemini-cli. The log line concerns sessions whose window runs a program the check does not know by name, such as Codex; how a session is judged is the same for every framework. The third is a test only.

## Side-effects questions

1. **Over-block:** a lasting name that nothing serves would now be announced; the addresses in the home network are announced beside it. The test refuses nothing.
2. **Under-block:** where the agent serves the lasting name itself, the throwaway tunnel stays its spare. A killed session that comes back under its name with the same program is not named again in the log. A Chrome that leaves the clearing unanswered once per file no longer turns the test red; a row in the small log tells it, and three such rows in 20 full runs reopen the question.
3. **Level of abstraction:** each change stands in the one place that makes the decision already.
4. **Signal vs authority:** no new authority. The log line judges nothing, and the address opens no tunnel.
5. **Interactions:** see above and each member's section.
6. **External surfaces:** none.
7. **Multi-machine posture:** the address is a multi-machine repair; the machine that announces must have this version. The log line works on each machine for its own sessions. The third is a test.
8. **Rollback cost:** revert the commit, or one member's files. Nothing is stored.

## Self-action

unbounded-self-action: no loop or timer is added. One test file may repeat one proof once, held by a flag.

## Class-Closure Declaration

unbounded-self-action: closure n/a, for the reason above.

## Seen before

- **Searched:** the history of the address function and of the tunnel; the history of the liveness check's log line; the run logs of the passkey tests since 18 December and the two changes of 24 December that made the misses name their reason and raised the limit (2026-12-24).
- **Differs:** see each member's section.

## Constitution check

Each change had its own run on 24 December 2026. Answers, with no change of direction:

- **Verify the State, Not Its Symbol (lasting name):** the function goes by what the owner has entered, not by a test whether the name answers. It did so before. Of the two names, the throwaway one is sure to die. A test was left out because a machine often cannot reach its own public name from inside the home network.
- **Judgment Within Floors (lasting name, log line):** the same point for the address. In the log, the same program in the same session is the same fact.
- **Bug-Fix Evidence Bar (lasting name):** partly open, and said so: that the failed calls stop is read on the real machine after the install.
- **Bounded Blast Radius (log line):** the entry of a session that ends by itself is removed. For a killed one a few dozen bytes stay until the server restarts.
- **Zero-Failure, Distrust Temporary Success (passkey test):** the root cause is not proven, and the record says so; the load is only the likely reason. So the use is limited to one exact wording and once per file, a second miss is red, and every use leaves a row that is counted after 20 full runs.
- **Verify the State, Not Its Symbol (passkey test):** a timeout at sign-out discards the first result. A lasting fault fails the fresh proof as well and is red.
- **No Unbounded Loops, Judgment Within Floors, Quantitative Claims (passkey test):** one repeat at most, the same rule the browser start has had; a row names its cause.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. Its verdict on the combined commit is given with the hand-in.

## Member: One fresh passkey proof when Chrome does not answer

### Three questions

1. **Harm removed, and how often:** on 24 December 2026 passkey-cold-proof-fixture needed a second try in two of three full runs (08:42 and 09:05 PT), each time with "cdp-timeout:Network.clearBrowserCache". A second try takes about a minute. The one at 08:42 also ordered a full check of main that nothing else asked for.
2. **Smallest change:** when the clearing of the browser cache stays unanswered, the file makes one fresh proof with a new Chrome, once per file. The browser start in the neighbouring file has the same rule since long, in the same helper file.
3. **Left out on purpose:** the program. Its limit stays 30 s, the most it accepts. The route case is left as it is, because it was not among the misses of the last two days. A lower load on the machine is left out too: the way the run is split saves more time than this costs.

### What is known and what is inferred

- Known: the wording of both misses, at the 30 s limit that an earlier change of the same day had set (20 s before).
- Known: from 18 to 23 December 299 runs on that machine had no second try of this file. They began when the peak load of a full run rose from about 20 to between 35 and 100.
- Inferred: that the load is the cause. No trial has shown it.
- Not known: whether Chrome answers late or never. A fresh Chrome helps in both cases; asking the same one again would help only in the first.
- Every used second proof is written to the small log beside the browser lock, with the cause "clear-cache". So the misses stay countable after this change.

### What changes

- `tests/helpers/passkeyStart.ts`: `passkeyProver`, and an optional cause in the log row.
- `tests/integration/passkey-cold-proof-fixture.test.ts`: the five direct proofs go through it; the time limit of these three cases is 180 s, so that a second proof has room.
- `tests/unit/passkey-start.test.ts`: cases for the new helper.

### 1. Over-block

None. Nothing is refused.

### 2. Under-block

A Chrome that leaves the clearing unanswered once per file no longer turns the test red. Only the row in `passkey-starts.jsonl` beside the browser lock tells it. The project for small failures reads that file after 20 full runs; three used proofs in 20 reopen the question. A second miss in the same file is red, and every other wording is red at once.

### 3. Level-of-abstraction fit

The helper holds the rule for all direct proofs of the file.

### 4. Signal vs authority compliance

No authority: test files only.

### 4b. Judgment-point check

No judgment.

### 5. Interactions

The key is not in the browser yet when the clearing before the sign-in page fails. At sign-out the proof has been made and the key removed; the fresh proof then repeats all of it.

### 6. External surfaces

None.

### 6b. Operator-surface quality

No operator surface: nothing the owner sees or taps changes.

### 6c. Delight the user

Nothing a person sees.

### Self-action
unbounded-self-action: one repeat at most per file, held by a flag.

### Simplest robust route
simplestRobustRoute: this is it: the rule exists already for the browser start.

### 7. Multi-machine posture
machine-local BY DESIGN: the same on every machine.

### Team posture
No person's content is involved.

### 8. Rollback cost
Revert the commit. Nothing is stored.

### Seen before

- **Searched:** the run logs since 18 December, the changes of this file on main, and the helpers of the passkey tests
- **Found:** #5048 and #5065 of 24 December, which made the misses name their reason and raised the limit from 20 to 30 s
- **Differs:** the longer limit did not cover it. This change does not wait longer; it starts again.

### Second-pass review

**Reviewer:** Ladder Operations (non-author). Asked for on 2026-12-24; the answer is recorded in the pull request's description.

## Member: A machine announces its lasting name, not a throwaway one

- **Harm:** a machine tells the others of its agent under which public address it can be reached. If its lasting name is served from outside the agent, the agent also opens a throwaway tunnel, and it announced that name. It dies with the tunnel. On 24 December 2026 one machine announced such a dead name since 07:58, its lasting name answered, and the history sync of another machine with it failed about 100 times an hour.
- **Smallest change:** one condition in the function that picks the address: a throwaway name does not win over a lasting name that the agent does not serve itself.
- **Left out on purpose:** any check whether an address is alive, and any change on the machine concerned.

### Summary of the change

The address a machine announces is its lasting name where that is served from outside the agent. Tier 1, one runtime file, about ten lines.

### Decision-point inventory

One condition over the tunnel's settings: a lasting name, no token, no config file, and a throwaway address.

### 1. Over-block

A lasting name that nothing serves would now be announced.

### 2. Under-block

Where the agent serves the lasting name itself, nothing changes.

### 3. Level-of-abstraction fit

Simplest sound route: the condition sits in the one function that picks the address, and reads the same settings the tunnel itself starts from.

### Framework generality

The change is framework-agnostic: it picks an address and has no branch on claude-code, codex-cli or gemini-cli.

### 4. Signal and authority

No new authority. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The address is used by the history sync and by every other call between the machines that goes over the public way.

### 6. External surfaces

No route and no field changes.

### 7. Multi-machine posture

This is a multi-machine repair. The machine that announces must have this version; the others read its entry as before. Its addresses in the home network are not changed.

### 8. Rollback cost

Revert the commit. No migration or state repair.

### Conclusion

The other machines are given a name that outlives a restart.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop, timer or retry.

### Evidence pointers

tests/unit/mesh-url-advertiser.test.ts.

### Seen before

- **Searched:** the history of the address function and of the tunnel; open changes that touch the same file.
- **Found:** the first version of this function made every address the tunnel reports win. That is right when the agent has no lasting name, or serves it itself.
- **Differs:** this one adds the case of a lasting name served from outside the agent.

### Constitution check

One run on this record, completed, three possible violations. Nothing was changed after it.

- **Verify the State, Not Its Symbol.** Right as a limit, and named above: the function goes by what the owner has entered, not by a test whether the name answers. It did so before too. Of the two, the throwaway name is the one that is sure to die.
- **Judgment Within Floors.** The same point. A test whether an address answers was left out on purpose: a machine often cannot reach its own public name from inside the home network, so the test could be wrong in both directions. The addresses in the home network are announced beside it in any case.
- **Bug-Fix Evidence Bar.** Partly open, and said so. The dead name and the failed calls were seen on real machines. That the calls stop can only be seen when the announcing machine has this version; it is read there after the install.

### Second-pass review

**Reviewer:** an independent reader, a separate Claude agent that did not write the change

**Verdict:** PASS on the code, by reading. It ran no test. One host name in a test was replaced by an example name after the reading.

1. The function and the tunnel get the same settings with the secrets filled in, and test them the same way, so they always agree on who serves the lasting name.
2. Added to the papers after the reading: the case of an old name that comes back without its token, and names outside the known domains.
3. Not new and not changed: an address is announced at the start and after a wake only, not after the tunnel has reconnected by itself. A lasting name makes that matter less.
4. The tests cover both sides of the function; the two places that call it are held by existing tests.

Tier 1. Runtime file: src/core/MeshUrlAdvertiser.ts. Test files: tests/unit/mesh-url-advertiser.test.ts.

- **Harm removed.** A machine tells the others of its agent under which public address it can be reached. If its lasting name is served from outside the agent, the agent also opens a throwaway tunnel, and it announced that name. It dies with the tunnel. On 24 December 2026 one machine announced such a dead name since 07:58, its lasting name answered, and the history sync of another machine with it failed about 100 times an hour.
- **Smallest change.** One condition in the function that picks the address: a throwaway name does not win over a lasting name that the agent does not serve itself.
- **Left out on purpose.** Any check whether an address is alive, and any change on the machine concerned.
- **Over-block.** A throwaway name that works is no longer announced where a lasting name is entered that the agent does not serve itself. If nothing serves that name, the others have only the addresses in the home network. That is an entry to correct. It can also arise when the owner's own tunnel token was replaced by the Cloudflare recipe and that recipe is then switched off: the old name comes back without its token.
- **Names outside the known domains.** Calls that carry a token go only to known address endings, and throwaway names are among them. A lasting name under another domain has to be on the allowlist for peer addresses, or those calls are refused. That already holds for named tunnels the agent runs itself. Signed calls are not affected.
- **Under-block.** With a token or a config file the throwaway tunnel is the backup of the agent's own named one, and its address keeps winning. Without a lasting name nothing changes.
- **What the operator sees.** The other machines reach this one under the same name after every restart.
- **Layer and authority.** The change picks which address is announced. It opens no tunnel and reaches nobody. See docs/signal-vs-authority.md.
- **Multi-machine posture.** This is a multi-machine repair. The machine that announces must have this version; the others read its entry as before. Its addresses in the home network are not changed.
- **External surfaces.** No route and no field changes.
- **Rollback.** Revert the commit. No migration or state repair.

### Seen before

- **Searched:** the history of the address function and of the tunnel; open changes that touch the same file.
- **Found:** the first version of this function made every address the tunnel reports win. That is right when the agent has no lasting name, or serves it itself.
- **Differs:** this one adds the case of a lasting name served from outside the agent.

### Constitution check

One run on this record, completed, three possible violations. Nothing was changed after it.

- **Verify the State, Not Its Symbol.** Right as a limit, and named above: the function goes by what the owner has entered, not by a test whether the name answers. It did so before too. Of the two, the throwaway name is the one that is sure to die.
- **Judgment Within Floors.** The same point. A test whether an address answers was left out on purpose: a machine often cannot reach its own public name from inside the home network, so the test could be wrong in both directions. The addresses in the home network are announced beside it in any case.
- **Bug-Fix Evidence Bar.** Partly open, and said so. The dead name and the failed calls were seen on real machines. That the calls stop can only be seen when the announcing machine has this version; it is read there after the install.

### Framework generality

The change is framework-agnostic: it picks an address and has no branch on claude-code, codex-cli or gemini-cli.

## Member: An unknown program in a session's window is named once

On 24 December one repeated line, about sessions whose window runs an unknown program, was 31 percent of one server's log: 9,476 times in 3 hours and 13 minutes (06:08 to 09:21 Pacific).
The line is now written once for each session and program.
Left out: a list of known programs, the other repeated lines of the watchdog, and any change to how a session is judged.

### Summary of the change

Tier 1. `classifyPaneCommand` in `src/core/SessionManager.ts` remembers for each session the unknown command it wrote last, and writes the line only when the command differs.

### Decision-point inventory

None is added or changed. The function returns the same verdict for every input.

### 1. Over-block

Nothing is blocked.

### 1b. Simplest robust route

Removing the line would hide a window with a really unexpected program. A list of known programs would need care with every new tool. One remembered text for each session is enough.

### 2. Under-block

The line about a bare shell, which marks a real end, is still written every time. A session that was killed and starts again under the same name with the same program is not named a second time until the server restarts; its start is logged elsewhere.

### 3. Level-of-abstraction fit

The rule stands where the line is written, so all callers of the function have it.

### 4. Signal vs authority compliance

Under docs/signal-vs-authority.md the line is a signal. No authority changes.

### 4b. Judgment-point check

No judgment by a model is added.

### 5. Interactions

No code and no test reads this line. The entry of a session is removed when the session ends by itself. For others one short text stays for each session name until the server restarts.

### 6. External surfaces

None. The line keeps its text.

### 6b. Operator-surface quality

Unchanged.

### 6c. Delight the user

Unchanged.

### 7. Multi-machine posture

Each machine writes its own log. No message between machines changes.

### 8. Rollback cost

A revert. Nothing is stored.

### Self-action

None.

### Related work

#5074 did the same for two other repeated lines.

### Seen before

Yes: #5074, this morning. This line was the largest one left after it.

### Class-Closure Declaration

unbounded-self-action: n/a, no loop, timer or retry is added; a repeated write becomes rarer.

### Tests

One unit case calls the real check: twenty checks of a Codex session give one line and the answer alive each time, another session gives its own line, and another program in the first session gives one more. No integration or e2e test is added: no route, setting or stored data changes.

### Constitution check

One run at 09:23 Pacific on 24 December on the side-effects record, 112 standards, two advisory findings, no change to the code made.

- **"Bounded Blast Radius":** the entry of a session that ends by itself is removed. For a killed one a name and a program name stay, a few dozen bytes, until the server restarts, which happens several times a day now. The exit codes beside it in the same class are kept the same way.
- **"Judgment Within Floors":** the line reports which program runs, and the same program in the same session is the same fact. A killed session that comes back under its name with the same program is not named again; its start stands in the log as its own line.

### Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author, 09:23 on 24 December. It passed the code and wanted no change: the verdict is the same in every branch, only this one line is held back, and the line about a bare shell stays. It noted that a session ended by the server keeps one short entry until the next restart.
