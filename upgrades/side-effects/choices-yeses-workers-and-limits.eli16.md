# Written choices and lost yeses count, agents set up workers, a missing page stops no call

**Change class:** correction — corrects: observed: on 27 December 2026 the code on main was read and refuses a milestone for a project that the owner chose only in a written message; on 27 December 2026 the server refused a deeper thinking mode for a worker conversation of the agent, because no person is bound to it; on 27 December 2026 a simulated provider reporting a missing billing page caused the next call to be refused; on 2 December 2026 the owner answered yes three times to the same question about the engine of a conversation before the change was made, and a yes to a question that a restart had wiped was not named at all — surface: the projects page and the route that writes milestones and the model, the thinking mode and the effort of a conversation and the calls to AI providers and the reply to a settings question in Telegram

These four small changes share no file and are tested together.

If you chose a project by writing its number or link in a message, your agent can now record milestones for it. The project page shows the date of your choice; a tap opens your own words and, separately, what your agent understood. A later message that takes the choice back stops new milestones.

Your agent does part of its work in conversations in which nobody else writes. Now it can set the model and the depth of thinking there itself. Conversations in which you write, and everything you chose, are not touched.

If an AI service only reports that its billing page is missing, the next request still goes through. A real spending limit still pauses requests for that login.

Your agent asks before it changes the engine or model of a conversation. If its server restarted before your yes arrived, it now tells you that your yes changed nothing and asks again.

To undo all four, revert the change.

## A project you chose in writing can record its milestones

Your agent sends you a list with numbers: 1 garden, 2 boat, 3 kitchen. You answer "2". For you the matter is clear: the boat it is.

Until now the server did not understand that. When the agent wanted to note a step for the boat, for example "paint the hull", it was told: this is not one of your projects.

Now the server looks at the original messages itself. Was there a list? Did you, and nobody else, answer "2"? Does the agent's reply link the 2 to the boat? Did you correct yourself later? Two things must come together: fixed rules check who wrote what and when, and a language model reads whether it is really a choice.

If everything fits, the agent may write down steps for this project. Nothing more. It does not become a permission for anything else.

On the project's page you see one line, "Chosen by you on January 2". Tap it, and you read your own words and, separately, what we understood. So you notice at once if we got it wrong. And if you write later "leave the boat", new steps stop.

When a message is missing or the reading is unsure, the server says no. It never guesses in your name.

To undo the change, revert it.

## An agent sets the model and thinking of its own worker conversations

An agent does part of its work in conversations of its own. Nobody writes there; the agent gives such a worker a task and reads the result. Every conversation has settings: which model thinks, and how deeply.

Before the server changes a setting it asks who the person of this conversation is. That is a good question. It keeps a program from changing something in a conversation in which you write. But in a worker conversation there is no such person and there never will be. So the question had no answer, and the server refused. When a hard task needed deeper thinking, the agent could not give it to its own worker.

Now the server knows a second answer. The settings of the agent name which conversations are workers. For those, and only for the model, the thinking mode and the effort, the agent may decide itself. The server still checks everything else: that nobody is bound there, that no person ever wrote there, that it belongs to no team, and that the present value was not chosen by a person. If one of these cannot be checked, the answer stays no.

And if you change something in the same second, your choice stays. The server compares once more in the moment of writing.

It is like a workshop with a sign: ask the owner before you move a machine. For the tools on the apprentice’s own bench nobody has to be asked. Until now the sign hung there too.

To undo the change, revert it.

## A missing billing page no longer pauses later requests

Imagine your agent asks an AI service to do some work. The service replies that it cannot find its billing page. That error says nothing about how much you have spent. Previously, the word “billing” alone could cause the agent to pause the next request for that login.

The agent now checks what the service reported. If the billing page is missing, the original request still fails. The next request can go ahead. If the service reports a spending limit or a payment refusal, the agent pauses requests for that login as before.

Pi can report that it has run out of resources using a special error type. The agent already recognized this when describing the problem. It now uses the same information to decide whether to pause.

We checked these cases with simulated errors. That tells us how the agent responds, but it does not tell us how often this happened in everyday use. The change leaves the waiting period and your account settings alone.

To undo the change, revert it.

## A yes to a lost settings question is answered and asked again

Your agent asks you before it changes which engine or model a conversation uses. You answer by replying yes.

The agent's computer kept these open questions only in its working memory. If its server restarted between the question and your answer, the question was still there in Telegram, but your yes changed nothing, and nobody told you.

Now your agent notices it. It tells you in one sentence that your yes changed nothing because the question was lost on its side, and it asks the same question again right away. If the setting is already the way the question proposed, it tells you that instead.

An old yes is never carried out later. Only a yes to the new question changes something.

To undo the change, revert it.
