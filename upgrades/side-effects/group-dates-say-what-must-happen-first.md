- **Harm:** People received dates without a reason, often later than the work needed. Problems that were seen in one place did not reach whoever could repair them.
- **Smallest change:** two sentences in one section that every agent already carries, and one step in the function that writes this section, so that a file with the earlier wording gets the present one. No gate, no model call, no setting.
- **Left out on purpose:** a program that checks dates or handed-on problems. Comparing estimates with the time really needed is a change of its own.

# Side-Effects Review — Group: every agent is told to say what must happen first when it gives a date, and to hand on problems outside its role

**Version / slug:** `group-dates-say-what-must-happen-first`

**Change class:** correction — corrects: observed: agents gave people dates without saying what the date depends on, and a problem seen outside the own role stayed where it was seen — surface: the section Agent-speed deadlines in the instruction file of every agent (CLAUDE.md, AGENTS.md, GEMINI.md)

## Summary of the change

Two sentences in an existing section, and a step that replaces the earlier wording of exactly this section in files that already have it.

## Composition

The single member is upgrades/side-effects/dates-say-what-must-happen-first.md, with its plain record upgrades/side-effects/dates-say-what-must-happen-first.eli16.md and its release fragment upgrades/next/dates-say-what-must-happen-first.md.

## Decision-point inventory

Is the earlier wording in the file letter for letter, with no further point behind it? Then it is replaced. Otherwise the file stays as it is.

## 1. Over-block

None. The text holds nothing back.

## 2. Under-block

Nothing checks that an agent follows the sentences. An agent can still give a date without a reason.

## 3. Level-of-abstraction fit

Simplest sound route: the one function that writes this section for every framework. A step of its own in the update program would repeat it.

## Framework generality

The same text and the same step for every framework: CLAUDE.md for Claude Code, AGENTS.md for Codex, Grok and Pi, GEMINI.md for Gemini.

## 4. Signal and authority

Guidance only. It gives an agent no new right and stops nothing. See docs/signal-vs-authority.md.

## 4b. Judgment-point check

No model is asked anything. Whether the earlier wording stands there is an exact comparison.

## 5. Interactions

The instruction file of Claude Code is written again at every update and gets the text from the template. Files for other frameworks get it through this function. Running the update twice changes nothing the second time.

## 6. External surfaces

The instruction files of an agent. An agent may say more often why a date is that date. No page, route or setting.

## 7. Multi-machine posture

Each computer writes its own instruction files when it updates. Nothing is exchanged between computers.

## 8. Rollback cost

Revert the commit. CLAUDE.md is written again at the next update. AGENTS.md and GEMINI.md may keep the two sentences, which do no harm there.

## Conclusion

New and existing agents carry the two sentences, and text an owner changed stays. Whether agents then give better dates is not shown by this change. The text grows by 307 characters. The part of the instruction file that is always loaded is then 76,198 characters long, with 7,802 free below its limit.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No timer, no start and no repeat is added.

## Evidence pointers

tests/unit/agent-speed-deadlines.test.ts. The text grows by 307 characters. The part of the instruction file that is always loaded is then 76,198 characters long, with 7,802 free below its limit.

## Seen before

- **Searched:** the places that write this section, their tests, and the earlier change that brought the section in.
- **Found:** the function returned a file untouched as soon as it had the heading. Agents that already had the section would never have received another wording.
- **Differs:** the earlier change added the section where it was missing. This one also replaces the earlier wording, and only when it stands there letter for letter.

## Constitution check

One completed run on 1 January 2027 on this record, 113 standards, one possible point. Two earlier runs on the two sentences alone are answered here as well.

1. **Rule 116, simplestRobustRoute.** Named here: the one function that writes this section for every framework takes one more step. The other way, a step of its own in the update program, would do the same work twice.
2. **Judgment Within Floors.** An earlier wording asked for a report on the same day. Changed: the sentence sets no fixed time.
3. **Least revelation.** Right, and added: share only what recipients may see.
4. **Close the Loop.** Right, and added: keep each problem on your list until someone agrees to take it. Nothing checks that an agent does so, and the paper says this.
5. **Migration Parity.** Kept: a section in the owner's own words does not get the two sentences, because the owner's words come first. All other existing agents get them with the update.

## Second-pass review

**Reviewer:** Nothing Falls Through, a session that did not write the change, on 1 January 2027. It ran no test files and tried the program on invented files.

**Verdict:** PASS on the code

1. The two sentences say what was ordered.
2. A first reading found a fault: an owner who later edited or removed one of the two new sentences got both back at the next update, and the other one stood there twice. Repaired with the line the reviewer proposed, and with a case of its own.
3. Now the earlier wording is replaced only where no further point follows it. The price: an owner who wrote a point directly behind the earlier wording does not get the two sentences.
4. Found harmless: the section at the end of a file with and without a line end, a byte mark at the start, a heading one level lower, the section twice, mixed line ends, and replacement signs in the owner's text.
5. If an example in a code block holds exactly the earlier section, the example gets the sentences and the real section does not. This is rare and cuts nothing, so it stays.
