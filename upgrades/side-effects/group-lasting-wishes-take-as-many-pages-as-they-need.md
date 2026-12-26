# Lasting wishes take as many pages as they need

**Change class:** correction — corrects: observed: on 26 December 2026 a new lasting wish pushed an older one, still valid, out of the text an agent gets after a compaction; in a long conversation most of the older ones were only counted — surface: the text an agent gets after a long conversation is condensed

## Summary of the change

Tier 1. `standingPacket.ts`: `renderLastingPages` replaces `renderLastingText` and returns one text per page; the packet's pointer names the hash of every page. `PostUpdateMigrator.ts`: the hook script takes the page as an argument and accepts a full page in any script (30,000 bytes instead of 26,000). `LASTING_WORDS_SETTINGS_HOOKS` holds one entry per page; setup and update add only those an agent does not have yet. `init.ts` and `settings-template.json` install the same entries.

## Decision-point inventory

No model and no gate. One rule: a line that does not fit starts the next page; after the last page it is counted.

## 1. Over-block

Nothing is blocked. A page whose file was changed after it was written is not shown; the other pages are.

## 1b. Simplest robust route

A larger number would be simpler, but the engine turns a longer text into a short preview, and everything would be lost. Printing fewer characters per wish would cut his words. Pages keep both the words and the way they are delivered.

## 2. Under-block

- A long message without chosen words is still only counted.
- The size of a page stays 500 characters under the limit measured, because that limit belongs to another program and may move.
- Beyond six pages the oldest wishes are counted. The last page says how many and where to look.
- If one of the hook entries fails or is slow, its page is missing. The other pages say how many there are, and page one of several names the file of the next.

## 3. Level-of-abstraction fit

The limit belongs to the engine's hook, so the split stands where the text for the hook is made.

## 4. Signal vs authority compliance

Under docs/signal-vs-authority.md: the text informs the agent. It opens and closes no gate.

## 4b. Judgment-point check

No judgment is added or replaced.

## 5. Interactions

- An old copy of the hook script prints page one as before.
- After a revert the extra entries stay in an agent's settings; the old script ignores the argument and would print page one once more for each. See section 8.
- The pages reach the session in any order; each names its place.
- Cost: up to five more short processes at a compaction, each with a time limit of five seconds, and a few thousand tokens in a very full conversation. A small one costs no more than before.

## 6. External surfaces

None. The staged files hold the operator's own words, on his own machine, as before.

## 6b. Operator-surface quality

Not touched.

## 6c. Delight the user

He does not have to repeat an old wish because he made new ones.

## 7. Multi-machine posture

Machine-local by design: the pages are built where the conversation runs.

## 8. Rollback cost

Revert the commit and remove the entries with a page number from the settings, else the first page is printed several times.

## Self-action

None is added.

## Seen before

- **Searched:** the history of standingPacket.ts and of the hook entries, on 2026-12-26
- **Found:** #5315 made the second text with one page, for the same limit of the engine
- **Differs:** it counted what did not fit; nobody had measured whether several hooks each keep the full size

## Evidence pointers

- Measured with Claude Code 2.1.358 in an empty folder with made-up text: 9,999 characters of one hook arrive whole, 10,500 as a preview; eight hooks at once all arrive whole, in any order.
- In a made-up situation with the real text, agents that did not see a wish acted against it in every run; with the pages before them, sorted by date, they acted right in every run. The wish of that trial had been replaced by a newer one since, so it shows the mechanism, not a loss.
- On a copy of the fullest real conversation every listed lasting decision stands on the pages, and no line twice.
- 29 test files that name the changed modules, with the files every source change needs, passed on a second machine, joined with main: 335 unit, 9 integration and 29 end-to-end cases, none skipped. One file passed only after its last check was moved before the step that changes the order; it was run again alone, and no source file changed in between.
The old program with the new and changed cases fails exactly five, by the names written down before the run.
The type-check is green on the same source joined with main; since then only two lines of a test moved.
- Not proven yet: the pages after a real compaction on the live server.

## Constitutional review

Checked once on the version before this one; five points. Two led to repairs.

- "Setup and update take the entry of page two as proof that all pages are there." Right, and repaired: each page is looked up by itself, and only missing ones are added. A case covers an agent with one page and one with three.
- "The message to the user promises all wishes, while some are only counted." Right, and corrected in the release note.
- "The limit of six pages has no derivation." It is a ceiling against a text without end, set by the agent that coordinates this work, at half as much again as the fullest real conversation needs today. When it is reached, the last page says how many are left out and where to look.
- "A page of 9,500 characters leaves room below the measured 10,000." On purpose: the limit belongs to another program. The room costs nothing, because a line that does not fit stands on the next page.
- "The agent must search for what is only counted." True, and older than this change, which makes the case rarer. A long message without chosen words cannot be shortened by a rule without the danger of changing its meaning.

## Class-Closure Declaration

unbounded-self-action: n/a. No loop, attempt, schedule or call is added.

## Second-pass review

**Reviewer:** No Security Stalls

Read by No Security Stalls, who did not write it. Repaired on the way: the hook left out a page of more than 26,000 bytes without a word, which a full page in Chinese, Hindi or a similar script reaches; the limit is 30,000 now and a case covers it. The way back names the settings entries that have to go with it.
A test run then found that an empty file was written for every unused page; an older case that counts the files showed it. A further page is now written only when it has text, or to empty one from before. The same reader read that place again: the code pass holds.
A test run found one fault in the new test, not in the program: its last line compared an order the test had changed itself. Two lines moved; the reader confirmed the code pass for that version.
