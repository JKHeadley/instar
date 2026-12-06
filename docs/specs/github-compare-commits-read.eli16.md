# Comparing two versions of the code no longer asks the owner for approval: the plain-English version

## What this is

When an agent uses a tool that reaches outside the machine, a safety check decides whether the action only looks at something (a read) or changes something. Reads go ahead. Anything that might change something needs a standing permission, or else the owner gets an approval card on their phone and their Needs-you list.

The check decides by the action's name. Names that start with words like get, list, fetch, read or search count as reads. Any name it does not recognise is treated as a change, on purpose, so that an unfamiliar tool can never slip through.

GitHub's "compare commits" action, used through the Codex connector, only reads: it is given a repository and two versions of the code and returns what differs between them. But "compare" is not one of the recognised read words, so the check treated it as a change. On 3 December that put two approval cards on Justin's phone and Needs-you list for nothing more than looking at a difference between two versions. They also filled the approval queue, which then refused a real request from another session.

## What changes

The Identity and Security session ruled that this one exact action is a read. The server now recognises the two registered full spellings of this tool's name as a read. It does this without adding the action to its table of known actions, so no new permission route or extra approval step is created. The hook that runs before each tool call recognises the same two exact names. Comparing two versions of the code through that connector no longer creates an approval card.

## What does not change

Only those two exact names change. A split spelling such as "github, compare, commits" as three parts, a different tool whose name merely contains "compare" or "diff", the same action on another connector, and any combined name such as "compare and merge" are still treated as changes and still go through the full check. Every real GitHub change, such as updating or merging a pull request, still needs approval exactly as before. No permission is widened for anything else.

## What you need to decide

Nothing. This removes a false approval request; it grants no new power.
