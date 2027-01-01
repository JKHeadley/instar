# Every start of a session shows the page of the standing decisions of the owner: side effects

**Change class:** capability — ladder: not applicable: it shows a page the agent keeps, decides nothing and calls no model

Tier 1. Runtime file: src/core/standingDecisionsPage.ts, src/core/answeredBefore.ts, src/server/routes.ts, src/server/CapabilityIndex.ts, src/users/MemoryPrivacy.ts, src/core/SessionManager.ts, src/core/PostUpdateMigrator.ts, src/commands/init.ts, src/core/installCodexHooks.ts, src/templates/hooks/settings-template.json, src/data/awareness/owner-standing-decisions.md. Test file: tests/integration/owner-standing-decisions-routes.test.ts, tests/e2e/owner-standing-decisions-alive.test.ts.

- **Harm removed.** An agent can keep a page of what its owner has settled for good. Until now only the look before a question to the owner read it. A session that had just started, or whose conversation had just been folded together, did not know the page. So it held work back that was long decided, or asked the owner the same thing again.
- **Smallest change.** One reader of the page for both uses, one read-only route, one small start program and its entry for Claude and Codex. No setting, no model call, no new stored format.
- **Left out on purpose.** Who may read the exact words of the owner, the look before a question, the start text, the text after a folding, and how the page is written.
- **Over-block and under-block.** A caller who may not read the page gets the same empty answer as an agent without a page.
- **Failure.** If the server gives no answer within three seconds, the start goes on. Only a session that surely belongs to the owner then gets one line with the path of the page. If the people cannot be counted, the page is not shown.
- **Does the server wait?** A start waits for one short read on the own computer, at most three seconds when the server is silent.
- **Layer and authority.** No new authority. The page approves nothing, and its first line says so. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each machine shows the page that lies on its own disk. Nothing is sent between machines, so pages on several machines can differ. The look before a question reads the same page of the same machine, and both say the same.
- **External surfaces.** The text a session gets at its start. No page, no button and no message to a person.
- **Rollback.** Revert the commit. The next update no longer writes the program; its entry then points to a file that stays on the disk and gets an empty answer for a route that is gone, so at most the one line appears until the entry is taken out.
- LIVE: on with the installation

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

## Framework generality

Claude and Codex sessions run the start program. Other programs get the description in the instruction text, which tells the agent where the page lies; there the agent has to look by itself, as before.
