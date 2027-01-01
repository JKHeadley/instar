# A letter to a resumed Codex conversation is confirmed as arrived: side effects

**Change class:** correction — corrects: observed: letters to a Codex conversation that was resumed two days after it began were never confirmed, although they stood in it — surface: a letter to such a conversation is confirmed as arrived, and one that was lost with a session that has ended is reported to its sender, as for every other Codex session

Tier 1. Runtime files: src/messaging/recipientTranscriptRead.ts. Test file: tests/unit/delivered-means-read.test.ts.

- **Harm removed.** Five minutes after a letter is handed to a session, the server looks whether it stands in the conversation. If not, it hands the letter over once more, and if that fails too, it tells the sender. For a Codex conversation that was resumed days after it began, the server found no conversation at all. So it could never say that a letter had arrived, and a letter that was really lost there would have been neither repeated nor reported.
- **Smallest change.** The server already knows how to find the day a Codex conversation began: the date is part of its number, and another place in the program reads it there. The check now uses the same function. No setting, no store and no second search is added.
- **Left out on purpose.** A conversation whose number carries no date is looked for as before, around the start of the session. The time limits, the one repeat and the notice to the sender stay as they are.
- **In both cases.** A Codex conversation begins on Tuesday. On Thursday its session is started again and goes on with the same conversation. A letter comes in on Thursday. The conversation file still lies in the folder of Tuesday. The server used to look only in the folders of Wednesday to Friday and found nothing. Now it looks in the folder of Tuesday too and sees that the letter has arrived.
- **Over-block.** Nothing is refused or held back. The search looks in at most three more day folders, and a file counts only when its name ends with the full number of the conversation.
- **Under-block.** If the number carries no date and the session was resumed later, the letter stays unconfirmed, as today. While a Codex session is running, a missing letter still gives no answer, because Codex writes a waiting letter into the file only at the end of its step. The repeat and the notice come once the session has ended, as today.
- **Layer and authority.** In the one function that finds the conversation file for this check. The check itself and what follows from it are not touched. It gets no new power. See docs/signal-vs-authority.md.
- **Interactions.** When the session has ended and the letter really is missing, the repeat and the notice that exist for all sessions now happen there too. A letter that stands there is marked as arrived and is never repeated.
- **Multi-machine posture.** Machine-local by design: machine-local-justification: hardware-bound-resource. The conversation file lies on the computer that runs the session, and that computer does the check, as before. The result goes back to a sender on another computer the existing way.
- **External surfaces.** Nothing new is shown or sent to a person. A sending session can now get the existing notice about a lost letter for such a conversation as well.
- **Rollback.** Revert the commit. No migration or state repair.

## Constitution check

One run of the constitution check on 2026-12-31, on the whole text without the numbers of the test runs: 3 findings. One changed the text, none changed a line of the program.

- Judgment Within Floors, the five minutes and the one repeat: both exist today for all sessions and this change does not touch them. It only makes the look possible where it found nothing before.
- Verify the State, Not Its Symbol, the newest copy of a conversation could be an incomplete one: the rule that the newest copy counts exists today. A copy that was not written to since the letter was handed over gives no answer, and no letter is repeated because of it. The same holds for a Codex session that is still running.
- No Deferrals, the text promised a look at the first real letter: right for this paper. The sentence is out. The look after the installation is recorded as a task of its own.

## Seen before

- **Searched:** open and landed changes to the check whether a letter arrived, and other places that look for a Codex conversation file.
- **Found:** the check, the one repeat and the notice to the sender exist. Another place already reads the first day from the number of the conversation.
- **Reused:** that function, and the existing search with its rule that the newest copy counts.
