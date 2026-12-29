# Chats name their project, accounts can use an own token, a first fetch does not block

**Change class:** correction — corrects: observed: on 28 December 2026 the list of chats named the project of a chat only below projects with a confirmed binding, so chats below every other project on the Work page looked loose; and on 28 December 2026 the server of a computer that fetched the shared documents for the first time stood still again and again for minutes, and in a trial a stop in the middle of a fetch lost text for good. S1788 is a capability, ladder not applicable: acts only for an account whose entry in the setup says so — surface: the list of conversations in the apps and the dashboard, which sign-in a new Claude session starts with, and the exchange of shared documents between the computers of one agent

These three small changes are tested together.

Chats that belong to a project are now listed under that project, for every project on the Work page. Old helper and test chats of the agent can be kept in one folded section, and a chat comes back into the list as soon as you write in it.

If your agent uses several Claude accounts, you can name an account whose sessions start with a long-lived token. It then keeps working when the normal sign-in of this account has ended. If the token fails, only the normal sign-in of the same account is used, never a key that costs money.

When your agent moves onto another computer, that computer first copies all shared documents. It now stays reachable while it does so. If the copy is interrupted, for example by a power cut, it goes on where it was, and no text is missing afterwards. Gaps from earlier are filled by themselves.

To undo all three, revert the change.

## A chat in the list names the project it stands under

Your agent has many chats. Some belong to a project. On the Work page you see all projects.

In the list of chats a chat should stand under its project. For that the list has to say which project it is. Until now it said so for a few projects only: those that had been confirmed in one special way. All other projects were missing. Their chats stood alone, as if they belonged to nothing.

Now the list looks at the same records as the Work page. So every project on that page counts, also a paused one.

There is a second small thing. Agents make chats for themselves, for example to try something out. When the agent has put such a chat aside as an old helper or test chat, and it is proven that nobody wrote in it, the list now says so. The apps can then keep these chats in one folded section. If you write in such a chat, it comes back into your list by itself. A chat that belongs to a project is never folded away.

Nobody sees a chat that they could not see before. If a chat stands below one that you may not see, the list does not tell you about that one.

You do not have to do anything.

To undo the change, revert it.

## A named Claude account can start its sessions with its own long-lived token

Think of a workshop with several vans. Each van has its own key, and that key wears out every few weeks. Then the van stands in the yard until the owner has a new key cut, even with a full tank.

There is a second key for each van that lasts much longer. Until now it was only used to read the fuel gauge.

Now the workshop can write beside a van: start this one with its long-lasting key. Vans without such a note are started as before.

What if that key does not turn? Then the helper takes the old key of the same van. The helper never takes the key of another van and never the rented one that costs money by the hour. If the old key does not turn either, the van rests, and that is said.

Whether a van can drive is believed only after its key has really started it once.

To undo the change, revert it.

## A first fetch of shared documents lets the server work

Your agent can live on more than one computer. When a new one joins, it first gets a copy of all shared documents.

Until now it did that in one breath. It wrote one document after the other and listened to nobody in between. With many documents the new computer did not answer for minutes.

Now it takes a short pause after every few pieces. In each pause it can answer you. The copy takes about as long as before, but you do not have to wait for it.

There was a second fault. For each document the computer first noted "I have this one" and only then wrote the text. If the power went out in between, the note stood there and the text was missing. The computer never asked for it again, because its note said it was there.

Now the text comes first and the note after it. A computer that already has such a note without a text finds it by itself and asks for the text again. If the other computer is switched off, it asks later. Until the text is there, the page of the document says so. Before, it called such a document empty.

You do not have to do anything, and you get no message about it.

To undo the change, revert it.
