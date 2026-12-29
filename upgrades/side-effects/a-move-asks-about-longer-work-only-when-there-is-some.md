# A move asks about longer work only when there is some: side effects

**Change class:** correction — corrects: observed: moving a conversation back asked about a run that did not exist — surface: the question before a conversation is moved from one paired computer to another

Tier 1. Runtime file: src/core/ownerRun.ts, src/core/TransferByNickname.ts, src/core/appConversationMove.ts, src/core/poolRouteGet.ts, src/core/ConversationRegistry.ts, src/commands/server.ts, src/server/AgentServer.ts, src/server/routes.ts. Test file: tests/unit/TransferByNickname.test.ts, tests/unit/pool-route-get.test.ts, tests/unit/app-conversations-pool.test.ts, tests/unit/app-conversation-identity.test.ts, tests/integration/pool-placement-transfer-routes.test.ts, tests/e2e/pool-placement-transfer-alive.test.ts.

- **Harm removed.** Moving a conversation back from another computer always asked the person to confirm that a piece of longer work would be interrupted. There was no such work. The person had to decide about something that did not exist.
- **Smallest change.** The read of the other computer goes the signed way that other reads between paired computers already take, and "no answer" becomes a state of its own with its own sentence. One small new file holds the second ask; both ways of moving share it.
- **Left out on purpose.** What happens when longer work is really reported: the question, its words and the need for a yes stay as they are. How a pair of computers climbs to passing messages on is not touched. Neither is the hand-over of a move to the leading computer.
- **Over-block and under-block.** Over-block: with an older version on the other computer the person is still asked once. Under-block: none known; no answer, a refusal, an answer without a list and a cleaned number all lead to the question.
- **Failure.** Every failure leads to the question with the true reason, never to a silent move and never to an invented run.
- **Does the server wait?** At most 5 seconds for the first ask, 0.7 seconds of rest and 2.5 seconds for the second. An answer that comes at once adds nothing.
- **Layer and authority.** No new authority. The other computer gives a paired computer one more list to read. Whether a conversation may move is decided as before, and longer work is cut only with a yes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The computer that is asked to move the conversation asks the one that holds it, signed between paired computers. Both need this version; with an older one on the other side the person is asked to confirm, as before, but with the true reason.
- **External surfaces.** POST /pool/transfer and the move of an app conversation: the new detail "run-state-unknown" with its own sentence, where an invented run stood before. GET /autonomous/sessions is one more read that a paired computer may ask for signed; it changes nothing there.
- **Rollback.** Revert the commit; the old question comes back. Nothing was written.
- LIVE: on with the installation; both computers need the new version for the signed answer, before that the person reads that the other computer is not answering

## Seen before

- **Searched:** both ways of moving a conversation (Telegram and the app), who asks the other computer, how that computer checks the question, and what happens with every kind of answer.
- **Found, the cause:** the question went out with the key of the asking computer. Each computer has its own key and accepts no other, so the answer was a refusal every time. The code read a refusal as a run in progress.
- **Found:** a conversation of the app that this computer never held had no local number here, and the check then answered "no run" without asking anybody. The number follows from the conversation itself, so it can be worked out.
- **Found in review:** the signed answer is cleaned of secrets, also inside a number. A row whose number was cleaned could be missed, and an answer without a list read as "no run". Both count as "no answer" now.
- **Honest limit:** a computer with an older version does not know the signed question. Until it is updated, the person is asked, with the sentence that the other computer is not answering.

## Constitution check

One completed run on the final record on 29 December 2026 at 09:56 Pacific, 113 standards, 4 possible points, all answered here:

- **Why two asks and not more (Judgment Within Floors):** the person waits for the move meanwhile. Two asks take a little over eight seconds at the very most. A third would lengthen every move from a computer that is really away. After two, the person reads the true state and can ask again at any time. The cause of the old question was no short failure at all but a refusal each time, and that is repaired.
- **A yes is asked while the state is unknown (Purpose, sign-off for a short list):** this is not new. The move could cut off work in progress, which cannot be put back. The change takes the question away where nothing runs, and tells the true reason where nobody can know.
- **The whole list goes to the other computer (Purpose, least revelation):** both computers belong to the same agent and are paired by its owner; conversations themselves move between them. The question comes signed, only a paired computer is answered, and the list is not kept there. A question for one conversation would need its number, which can differ between the two; the list avoids a wrong "no".
- **The look on two real servers comes after the installation (No Deferrals):** before the seal a move over the real routes of two servers of throwaway agents is a case of this change. The look after the installation is entered in the list of looks.

## Framework generality

No framework difference. The list of longer work is the same for claude-code, codex-cli, gemini-cli and any other framework.
