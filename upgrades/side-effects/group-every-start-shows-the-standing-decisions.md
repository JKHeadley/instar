- **Harm:** An agent can keep a page of what its owner has settled for good. Until now only the look before a question to the owner read it. A session that had just started, or whose conversation had just been folded together, did not know the page. So it held work back that was long decided, or asked the owner the same thing again.
- **Smallest change:** one reader of the page for both uses, one read-only route, one small start program and its entry for Claude and Codex. No setting, no model call, no new stored format.
- **Left out on purpose:** who may read the exact words of the owner, the look before a question, the start text, the text after a folding, and how the page is written.

# Side-Effects Review — Group: every start of a session shows the page of the standing decisions of the owner

**Version / slug:** `group-every-start-shows-the-standing-decisions`

**Change class:** capability — ladder: not applicable: it shows a page the agent keeps, decides nothing and calls no model

## Summary of the change

standingDecisionsPage.ts holds the reader and the text. answeredBefore.ts uses the reader. routes.ts gets one read-only route. The start program comes from PostUpdateMigrator.ts and is entered for new and existing agents, for Claude and for Codex.

## Composition

The single member is upgrades/side-effects/every-start-shows-the-standing-decisions.md, with its plain record upgrades/side-effects/every-start-shows-the-standing-decisions.eli16.md and its release fragment upgrades/next/every-start-shows-the-standing-decisions.md.

## Decision-point inventory

Is there a page, may this caller read it, how many whole lines fit: facts read from the disk, the proven session and the settings. No judgment is made.

## 1. Over-block

An agent with several people whose memory protection is off sees no page at a start, also not in its scheduled runs. The instruction text says so in one sentence, so that an agent that misses it finds the reason.

## 2. Under-block

Several WhatsApp or iMessage addresses are not counted as several people, because they are often addresses of one person. With memory protection off such an agent shows its page to every conversation. The neighbouring rule for remembered preferences counts in the same way.

## 3. Level-of-abstraction fit

Simplest sound route: the start of a session, where every session passes. A line in the instruction text alone would again depend on somebody remembering it.

## Framework generality

Claude and Codex sessions run the start program. Other programs get the description in the instruction text, which tells the agent where the page lies; there the agent has to look by itself, as before.

## 4. Signal and authority

No new authority. The page approves nothing, and its first line says so. See docs/signal-vs-authority.md.

## 4b. Judgment-point check

No model call is added.

## 5. Interactions

The look before a question uses the same reader and keeps its own larger limit. The start text and the text after a folding are not touched; this text comes from its own program, so neither shortens the other. The learned preferences stay as they are.

## 6. External surfaces

The text a session gets at its start. No page, no button and no message to a person.

## 7. Multi-machine posture

Each machine shows the page that lies on its own disk. Nothing is sent between machines, so pages on several machines can differ. The look before a question reads the same page of the same machine, and both say the same.

## 8. Rollback cost

Revert the commit. The next update no longer writes the program; its entry then points to a file that stays on the disk and gets an empty answer for a route that is gone, so at most the one line appears until the entry is taken out.

## Conclusion

A session starts with what is settled when it may read it, and in every other case the start is as before. To be looked at after the installation: one new session of Claude and one of Codex begin with the page and show it once, so does a session after a folding, and an agent without a page starts as before.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. Each read ends with its answer. Nothing is stored and nothing runs on.

## Evidence pointers

tests/integration/owner-standing-decisions-routes.test.ts, tests/e2e/owner-standing-decisions-alive.test.ts. To be looked at after the installation: one new session of Claude and one of Codex begin with the page and show it once, so does a session after a folding, and an agent without a page starts as before.

## Seen before

- **Searched:** every reader of the page, everything that prints text at a start, and every rule about who may see the words of the owner.
- **Found:** the look before a question reads the page. The learned preferences reach a start by a route and a start program. A rule for the exact words of the owner exists already.
- **Used again:** that rule, the form of the page with its two marks, the masking of keys, and the way start programs are installed.
- **Differs:** the learned preferences are what the agent has inferred, and they can be switched off. This page is kept by hand and holds what is settled, therefore it has its own route and does not hang on that switch.
- **Honest limit:** the page is as good as it is kept. The change does not write it.

## Constitution check

One completed run on the record on 29 December 2026 at 19:42 Pacific, 113 standards, 8 possible points, all answered here:

- **Several WhatsApp or iMessage addresses (An Instar Agent Always Serves a Team):** a real limit, named in the record. The existing rule for the learned preferences counts people in the same way, and this change takes over that count instead of making a second one that says something else. With memory protection on, the proof of the session decides and not the count. Whoever wants to count such addresses as people changes the one place for both.
- **No page with several people and protection off (Judgment Within Floors):** while the protection is off, the server has no proof of which person a session serves. A check of the exact reader would have nothing to check. Showing the page there would show it to everybody. With the protection on, exactly that check is made and the owner's own session sees the page.
- **Three thousand characters and whole lines (Never Silently Cut the Data a Decision Depends On):** the cut is not silent. When lines are left out, the text ends with "The page goes on" and the path; when a page is too large or its marks do not fit, one line says that it could not be shown and where it lies. The eight thousand bytes stand below the ten thousand at which Codex cuts the middle out of such a text. The three thousand characters keep room beside the other texts of a start.
- **Only Claude and Codex (Framework-Agnostic and Framework-Optimizing):** both programs for which a start program is installed today get it. The answer itself is a plain route that every program can read, and the instruction text tells how.
- **Other programs have to remember it (No Manual Work):** true, and as before for them. The change makes nothing worse there and says so in the record.
- **Each machine reads its own page (Always a Multi-Machine Entity):** the look before a question already reads the page of its own machine, and a start must say the same as that look. Carrying the page to the other machines is not part of this change. The record now says plainly that pages on several machines can differ.
- **No ladder of maturity (Maturation Path):** the ladder is for functions that decide or act. This one shows a text that the agent wrote itself, and without a page it does nothing.
- **A look after the installation (No Deferrals):** nothing of the proof is put off. The start program, the updater and the production server run together in a test before the landing. The same test holds that the entry carries no limit to one kind of start, and that is how Claude calls it for a new start, a resume, a clearing and a folding. A real start and a real folding are looked at after the installation as an extra; that look stands in the list of looks with its builder.

## Second-pass review

**Reviewer:** Context Budget, a session that did not write the change, on 29 December 2026.

**Verdict:** PASS on the code

1. All of the source and both test files were read. Every way to an empty answer was followed: an agent with several people whose memory protection is off, a list of people that cannot be read, a start before the protection is connected, a session of somebody else, a run in a place of its own and an unmarked start with several people. Each gets the same empty answer and no hint that a page exists.
2. A scheduled run counts only through the proof of its own session, never through what a caller says about itself.
3. The look before a question behaves as before with the shared reader: no page, marks that do not fit and a page that is too large still give nothing.
4. The limits in characters and bytes stay under those of both programs that run the start hook.
5. Known and accepted: several WhatsApp or iMessage addresses do not count as several people, because they are often addresses of one person. The neighbouring rule counts in the same way.
6. At the wish of the reader thirteen more test files that count or compare start entries stand in the list.
7. The reader ran no tests. The test runs are listed apart.
8. After the reading one line of one test changed: a stand-in lacked a part that the real program asks for. No source line changed. The reader read this difference and the PASS holds for it.
9. On 30 December the change moved to a newer base. Every changed line of the source and of both tests is the same as in the version that was read; a program compared them. The type check, the code rules and the test files ran again on the new base.
