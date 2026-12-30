# Finished work reaches the conversation that waits, and the list shows what needs you

**Change class:** capability — ladder: not applicable: the feature board shows dates from reviews that exist and changes no decision

These four small changes share no file and are tested together.

When one of your conversations gives work to another, it now hears by itself when the work is done, even if nobody wrote back. Before, it only heard when it had asked for that beforehand, and that hardly ever happened. Nothing is sent to you, and a conversation you paused stays quiet.

Short Codex helpers get their start text from the folder of the agent. On a computer where Codex had never been opened by hand they started without it, and nothing said so. Now the program records the folder as trusted before a helper starts, as it already does before a conversation.

The Conversations page now shows which project a chat belongs to and whether it needs you. A project that needs an answer shows Waiting on you beside its name, and each row says when the conversation was last active.

Suppose a feature was due on Monday, the plan later moved to Friday, and the work was finished on Wednesday. The board now says that it was finished two days after the first plan. If only the day of the check is known, the board says so and does not guess.

To undo all four, revert the change.

## What a conversation waits for is looked at every few minutes by itself

Nora asks Tim to bake bread. Then she sits down and waits.

Tim bakes the bread and puts it on the table in the kitchen. But he tells nobody. Nora sits in her room. She gets up and looks. Nothing yet. Later she looks again. Then she forgets it, and the bread gets cold.

There was a helper who could go and look for her. But only if Nora had written on a special list: "I am waiting for bread." Nobody ever wrote on that list.

Now the helper reads the note that Nora gave to Tim anyway. "Bake bread," it says. So he knows by himself that she is waiting. Every few minutes he looks at the table. When the bread is there, he goes to Nora and says: "Your bread is ready."

If five things are ready, he does not come five times. He brings the news together. And if Nora has said that she wants to be left alone, he does not come at all until she is back.

Some things he cannot know. If Nora only thinks about bread and gave no note to anybody, he does not guess.

To undo the change, revert it.

## Codex helpers get their start text on every computer

Imagine a new helper who comes to work for an hour. On the desk lies a sheet: who you work for, what matters here. But the helper may only read sheets from a desk that is on the list of trusted desks.

When somebody sat down for a long talk, the program put the desk on the list first. For the short helpers it did not. On most computers this went unnoticed, because a long talk had happened there before. On a computer with only short helpers the desk was never on the list. The helpers worked without the sheet and did not say so.

Now the desk is put on the list before a short helper comes as well. It is only the own desk of the agent, never another one, and if somebody wrote "not trusted" there, that stays.

To undo the change, revert it.

## See project status in the conversation list

The Conversations page can now show which project a chat belongs to and whether it needs your attention. You can see when the conversation was last active before you open it. A project that needs a reply can show “Waiting on you” alongside its name. When a project has the same title as the conversation, the row avoids repeating it.

You can open a conversation while the page is still checking for project details. The page leaves room for a short second line so the links stay in place as information arrives. If a project cannot be matched to the conversation, or the server does not know its status, that space can stay blank. A blank line says nothing about whether anyone needs your help.

The time comes from the conversation record. It can differ from the time someone last changed the project. The page uses the existing project list available to the owner and checks that the same reader still has the page open before adding details.

On a phone, titles that differ only at the end can look alike until opened. A row without project details keeps a blank second line so links stay in place when details arrive.

To undo the change, revert it.

## Compare the first plan for a feature with its completion date

Suppose a repair was due on October 5. Someone moved the target to October 12. The repair finished on October 7, and a reviewer checked it on October 9.

The board shows that the repair finished two days late against the first plan. Open the row to check the dates. If the review only says when someone checked the work, the board keeps the completion date unknown.

What if the first plan is missing? An older review might have expired, or a stage might have started without a target. You will see “First plan unknown” when you open the recorded result. There is no early or late label in that case.

A feature can finish one stage and then need more work. The board keeps the earlier result and starts a separate entry for the reopened stage. This keeps a date from the first attempt from making the second attempt look finished.

The comparison counts calendar days. A plan for December 31 and a finish on January 1 are one day apart, even though the year changed. You can check the years in the details.

To undo the change, revert it.
