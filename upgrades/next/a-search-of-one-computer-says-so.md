# A search that reached only one computer says so

## What Changed

When a team member searches all conversations, the answer now carries "scope": "machine", and the page says "Only conversations on the computer that answered were searched." The search of the owner is unchanged.

## What to Tell Your User

If somebody in your team searches the conversations and finds nothing, the page now tells them that only one computer was searched. For you nothing changes: your own search looks at all your computers and names one that does not answer.

## Summary of New Capabilities

None. This is a correction.

## Evidence

To be looked at after the installation: with a throwaway agent and an invented team member, one search with matches and one without; both show the sentence, and the search of the owner does not. One case runs the real page code with an invented answer: the sentence stands with a match and without one, and is absent when every computer was asked. Two cases run the real route with two computers, once by words and once by meaning: a team member gets the scope, nothing about the other computer, and no question goes out to it; the owner gets no such word. These three fail without the change. One line in the end-to-end case holds that the answer to the owner has no scope; it is green before and after.
