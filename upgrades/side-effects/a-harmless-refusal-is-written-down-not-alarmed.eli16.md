# A refusal of the older sign-in is written down, not alarmed, while signed reads work

An agent can live on several computers. These computers talk to each other in two ways. The older way uses a shared key. The newer way signs each request, so no shared key is needed.

Sometimes one computer no longer accepts the older way, for example because its key was changed on purpose, while the newer way works perfectly. Until now the agent raised an alert about this, and because it keeps no memory of it over a restart, the same alert came back after nearly every start. On 27 December 2026 that happened 13 times. Nothing had changed in between. Alerts like that teach people to look away, and then a real one is missed.

Now this one case is only written into the agent's log. The alert stays for the case that matters: when a computer refuses the older way and the newer way does not get through either. Then the agent really cannot read that computer, and it says so as before. If the newer way stops working later, the alert comes at once.

Nothing about access changes. The computer that refused still refuses: actions that need the older way still fail there, and the agent still gives it no such work and says why when it chooses a computer. Whoever takes this change back gets the repeated alert again and nothing else.