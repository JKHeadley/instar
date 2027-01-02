# Every agent is told to say what must happen first when it gives a date, and to hand on problems outside its role: side effects

**Change class:** correction — corrects: observed: agents gave people dates without saying what the date depends on, and a problem seen outside the own role stayed where it was seen — surface: the section Agent-speed deadlines in the instruction file of every agent (CLAUDE.md, AGENTS.md, GEMINI.md)

Tier 1. Runtime file: src/scaffold/agentSpeedDeadlines.ts. Test file: tests/unit/agent-speed-deadlines.test.ts.

- **Harm removed.** People received dates without a reason, often later than the work needed. Problems that were seen in one place did not reach whoever could repair them.
- **Smallest change.** Two sentences in one section that every agent already carries, and one step in the function that writes this section, so that a file with the earlier wording gets the present one. No gate, no model call, no setting.
- **Left out on purpose.** A program that checks dates or handed-on problems. Comparing estimates with the time really needed is a change of its own.
- **Over-block and under-block.** A section changed by the owner does not get the two sentences, nor does one with an own point of the owner directly behind it. That is on purpose: the owner's words come first.
- **Failure.** If the file cannot be read or written, the update reports it as before, and the file stays as it was.
- **Does the server wait?** None.
- **Layer and authority.** Guidance only. It gives an agent no new right and stops nothing. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each computer writes its own instruction files when it updates. Nothing is exchanged between computers.
- **External surfaces.** The instruction files of an agent. An agent may say more often why a date is that date. No page, route or setting.
- **Rollback.** Revert the commit. CLAUDE.md is written again at the next update. AGENTS.md and GEMINI.md may keep the two sentences, which do no harm there.
- LIVE: with the installation: a new agent gets the sentences when it is set up, an existing agent when it updates. No setting has to be changed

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

## Framework generality

The same text and the same step for every framework: CLAUDE.md for Claude Code, AGENTS.md for Codex, Grok and Pi, GEMINI.md for Gemini.
