# Account-move continuity repair: plain-English overview

## What this is
Our agents can move a running conversation from one subscription account to another, for example when an account runs low. A move stops the conversation on the old account and starts it again on the new one, and it is meant to pick up where it left off.

On 5 December several Codex conversations were moved and started over from scratch, while the logs said the conversation was "preserved". This change fixes the most likely cause and stops the system claiming success it hasn't checked.

## What goes wrong today
- **Codex conversations have nowhere to keep their id.** When a conversation stops, the system notes its id so the restart can continue it. For Telegram conversations, that note-keeper was built for Claude only: it labels every id as Claude's and refuses to write one for a Codex conversation. So a restarted Codex conversation finds no id and begins fresh, on any account. The code shows this clearly; a test will confirm it caused the 5 December losses.
- **A smaller fault on the same path:** when checking that a Codex conversation's file exists, it only looks in the default account's folder.
- **Nothing is checked before the stop.** If the conversation can't be continued, nobody finds out until it is already gone.
- **Success is claimed without proof.** Any restart that doesn't crash is reported as "conversation preserved".
- **The check meant to wait for a reply to finish never acts.** It only writes a note, and a move asked for by a person is treated as an emergency move that goes ahead after a short wait.

## What already exists (and is kept)
The system already copies Claude, Codex and Antigravity conversation files to the new account when the new session starts. That copying stays as it is. Slack conversations and Antigravity conversations each already have their own id store, and those stay too.

## What is new
1. **Keep the right id for every kind of conversation.** The id record keeps a separate place for each kind of conversation (Claude, Codex), so saving one never overwrites the other. Each saved id records which account it ran on, and the file check looks in that account's folder. A Claude id is still never handed to Codex or the other way round. When the system switches a Codex conversation's settings, it now reads that same id record, so both kinds of restart pick up the same id. Ids already in the older Codex store are copied over once, the first time the new version starts, into empty places only, so none is lost by the upgrade. When a conversation is deliberately started fresh (for example because the people allowed to see it changed), every id for it is cleared and never brought back. An id that fails to resume is cleared too, so the next start is clean. Older versions can still read the Claude ids if the change is ever rolled back.
2. **Check before stopping.** The move confirms, within a time limit that grows with the size of the conversation file:
   - it knows the conversation's id;
   - it can find the conversation's file;
   - the restart will look up that same id, in the store it actually reads;
   - the conversation can be copied to the new account. For Claude and Codex this is a real copy, made before the stop. Antigravity can only be copied after the stop, so beforehand the move checks everything that copy will need (same owner on both accounts, the file can be copied, the new folder is writable). If the copy still fails after the stop, the result says plainly that the conversation started fresh.
3. **Refuse when the check fails, unless the old account can no longer serve this conversation.**
   - If someone asked for the move, or the system is moving it to balance accounts, the conversation is left running untouched and the move says why.
   - If there is recent evidence that the old account can't serve this conversation, staying put would lose it anyway. The evidence is one of: it hit its usage limit, its login expired, it was benched by a device limit, or its login was lost. The condition is checked again at the moment of the stop, and if the conversation has replied since, it doesn't count. A guess from reading the screen alone doesn't count either. An account that is merely slow, briefly throttled or degraded doesn't count either. So the move goes ahead, says plainly that the conversation may have started fresh, and raises a notice. An automatic move without such evidence waits; after three waits in a row it raises a notice for a person and stops retrying, instead of going ahead blind. Waiting is never counted as a failed move, so it can't trigger a "gave up" message.
   - Restarting a conversation on the same account (for example after a login refresh) is not a move and is unchanged.
4. **Honest results.** Every move reports one of four results and names the account it actually landed on:
   - **pending:** the restart was launched to continue the same conversation;
   - **resumed:** the first new reply landed in that same conversation file, which still begins exactly as it did before the move (checked against a fingerprint taken before the stop; for Antigravity, its own sign that it resumed the same conversation);
   - **fresh:** it started over;
   - **unknown:** something couldn't be checked. This never counts as success.
5. **A small status page lists recent moves and their results.** A move shows as "unconfirmed" only when a new message reached the moved conversation and an hour went by without confirmation. A quiet conversation simply stays "pending". Until the first-reply check exists, moves are simply listed and nothing is raised about them. After that, an hourly check sends at most one notice listing any newly unconfirmed moves. The list keeps the most recent 500 moves. The page shows account names only, never folder paths.
6. **The wait-for-the-reply check acts where it is switched on.** A move someone asks for is refused while a reply is running, and they can try again a moment later. A move the system starts to balance accounts waits instead. Refused and waiting moves are kept out of the numbers that decide when this check reaches other agents. Because those numbers now count only automatic emergency moves, their measuring period starts again from this release. Log lines that used to say "conversation preserved" now name the actual result.

## Safeguards
- A conversation that can still be served is never stopped unless it can be continued. This applies on every agent, whether or not the wait-for-the-reply check is on there.
- Claude and Codex conversation files are copied, never deleted; an Antigravity source copy is removed only after the new session confirmed it resumed, as today. A copy made before the stop is compared by its contents afterwards and brought up to date in place, so a move leaves one complete copy on the new account, even after several refused tries.
- The wait-for-the-reply check reaches other agents through its existing rollout plan, which waits for measured results first. Turning it back to watch-only is one existing setting.
- For Codex, "busy" is read from the conversation file itself: a reply or tool step that started and hasn't finished or been cancelled. Not from timing or the screen. The whole latest reply is read, however long.
- The last busy check runs right before the stop. A message arriving in that split second could have its reply interrupted. The message itself is not lost, but no automatic re-send is promised. This small gap is stated openly.
- Before it ships, a throwaway test agent proves it end to end on real Telegram and Slack test channels: after a move, the conversation still remembers what was said before.
- Agents get a short note explaining why a move was refused and what each result means.

## What a reader needs to decide
Nothing blocking. The last step, "resumed", needs the Echo Bugs session's check that the first new reply really continued the conversation. Until that lands, successful moves show "pending", which is honest but less final.
