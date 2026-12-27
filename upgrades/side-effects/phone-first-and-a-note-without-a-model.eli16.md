# The dashboard opens with the phone, and an uncertain delivery needs no model

**Change class:** correction — corrects: observed: on 27 December 2026 the dashboard offered only the PIN on a computer that was not linked; between 26 November and 26 December 2026 a model was asked for a diagnosis of an uncertain delivery although it was given no evidence, and 275 of these calls ran out of time — surface: the sign-in page of the dashboard and the note on an uncertain Telegram delivery

These two small changes share no file and are tested together.

On a computer that is not linked yet, the dashboard now shows a code to scan with the Instar app first. The PIN stands right under the code. On the browser of a phone the PIN page stays.

Sometimes the connection breaks while a message is sent, and the agent cannot know whether it arrived. It now writes down plainly what is known, and asks no language model that knows nothing more.

To undo both, revert the change.

## The sign-in page of the dashboard can be opened with the phone

Think of a house with a front door and a side door. The mother has two ways to open a door: a number she knows by heart, and her phone, which knows her face.

Until now the side door, where the letters are read, understood the phone. The front door did not. It only asked for the number. Who wanted to use the phone had to walk round to the side door first, read a letter there, and come back.

Now the front door shows the same picture code as the side door. The mother holds her phone in front of it. Both show the same short code, so she knows that it is really this door. She looks at her phone, and the door knows her.

First the door lets her read the letters. Then it asks her phone once more: “The whole house too?” She looks again, and the house is open.

Under the picture stands a small line: “Use your PIN instead.” Who likes the number better takes it, and the door does not ask again.

If she once said “forget this door”, the door says so honestly, and shows a new picture. And a stranger who walks up to the door sees only the picture. The phone in her pocket stays quiet, because the picture alone never calls it.

To undo the change, revert it.

## The note on an uncertain delivery is written by code

Sometimes an agent sends a message to Telegram and the connection breaks before the answer comes back. The message may have arrived, or it may not. The agent writes down that it does not know, and it does not send the message again, because the person could then get it twice.

Until now one more thing happened. The agent asked a language model to diagnose what had gone wrong. The model was given the number of the message and a short reason code, and nothing else. It could not look at Telegram and it had no other evidence. What it wrote could only be the code in longer words.

These questions were asked at the worst moment, when the connection was bad. In one month 275 of them ran out of time.

Nobody used the answers. They stood in a record that is read only by somebody who looks up that one message. No decision rested on them.

Now the agent writes one sentence itself: no complete receipt was recorded, the message may or may not have arrived, and it is not sent again on a guess. The reason stands beside it. That is everything that is really known.

The design had called the question to the model a supervision. That was not right, because it never saw anything it could have supervised. The design now says this openly. A real supervisor for this part is still missing, and that stays an open task of its own.

To undo the change, revert it.
