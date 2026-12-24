# Two small repairs

**Change class:** correction — corrects: observed: since 17 December 2026 one of five machines could not confirm the shared conversation list because its key files have their old names, and on 22 and 23 December five tool calls opened approval requests on one agent and one messaged its owner — surface: the confirmation of the shared conversation list, and tool calls that need approval

These two repairs belong to different parts of the program and share no file. They are tested together, because one long test can serve both.

## A computer set up early can confirm the shared conversation list

**What this is about.** An agent can run on several computers and keep one list of conversation groups for all of them. Before the list accepts changes, every computer must confirm it once with its own signature.

**What went wrong.** Since 17 December four of five computers have confirmed, and the fifth refused every time. Its log now says why: a file is missing. Each computer has two private key files. Some months ago their names were changed. Computers set up before that still have the old names, and the fifth is one of them.

**What already exists.** The part that loads the keys knows both names, so everything else works on that computer. But the confirmation first makes sure the key files are safely on the disk, and that step looked only for the new names.

**What is new.** That step, and one check of disk space that would fail in the same way later, now look for the file that is really there. If both names exist, the new name wins, as in the loader. If neither exists, the confirmation is still refused.

**What stays safe.** No key is moved, renamed, copied or changed, and none is written to a log. The files are still only secured on the disk, as before.

**What it does not do.** It does not bring that computer's own list of the other computers up to date; that list is old in other places and is repaired separately.

**What there is to decide.** Nothing. Undoing the change brings the refusal back; nothing is saved.

## A tool call no longer starts an approval message

Some actions I take through a connected service need your approval. Before I can send you approval cards in a chat, you accept that chat once by sending back a set sentence. Until now, any tool call that lacked an approval could start that step. You received a long sentence to copy, with no sign of what I was trying to do.

That happened for harmless things. On 22 and 23 December five calls on one agent opened such a request. Three of them only looked something up: a trust list, a schedule and the jobs of a test run. One message reached the owner. A daily limit held back the rest.

Now a tool call never starts that step. If you have not turned on approvals in the chat, the call is refused to the session that made it. The answer says that nothing was saved and that you were not contacted. The session looks for another way or goes on with other work.

If you have turned on approvals, nothing changes. Your cards arrive as before. When you ask me to request a permission, I still ask for your acceptance first. No call gains any access from this change.
