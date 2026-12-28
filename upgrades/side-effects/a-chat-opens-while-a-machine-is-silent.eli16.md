# A chat and the topic list open while another machine is silent

Your agent can live on several computers, and the messages of one chat can lie on more than one of them. When you open a chat, the computer you ask calls all the others and puts the answers together.

Until now it waited for each of them. If one computer was asleep, it waited two full seconds, every time you opened a chat. The list of topics did the same.

Now it remembers the newest page each of the others gave last. If one does not answer in time, that page is shown, and the question goes on in the background. From then on nobody waits for that computer until it answers again. When the answer comes, the next look has it. The answer also says which computer is still missing, so an app can ask once more by itself.

Who may see a chat is asked first, before anything remembered is touched. If the other computer says no, its remembered pages are thrown away.

If you scroll back to older messages, it waits as before, so that no message is left out.

To undo the change, revert it.
