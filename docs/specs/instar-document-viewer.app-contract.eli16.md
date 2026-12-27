# What the server and the iPhone app agreed on, explained simply

Two teams build Instar documents. One builds the server that keeps the documents. The other builds the iPhone app that opens them. If each team guessed what the other one sends, a tap on the phone would often end in an error. So they wrote down, point by point, what the phone sends, how it signs it, and what the server answers. This paper is that agreement.

**Signing.** Every comment, answer or change from the phone is signed with a key that never leaves the phone. The server checks the signature before it does anything. A signature made for one document cannot be used for another one.

**Opening.** The phone asks the agent for a document and gets the address of a page. If the agent has no permanent address, it says so in a plain sentence, and the app shows that sentence.

**Linking a computer.** A computer that wants to read documents shows a code. The person scans it with the app, compares the short code on both screens, taps "Link for 30 days" and confirms with Face ID. The server remembers the computer until the end the phone signed, at most 30 days. This works the same way for the owner of the agent, for a member of the team and for a guest. A guest's computer can only read.

**What changed in December 2026.** The first version of this agreement said that the owner's phone is refused here and has to approve the computer in another place. That is no longer true, and the points about linking now say so. The answers for members and guests stayed as they were.

**What the paper does not decide.** It says nothing about the look of the app or of the page. What a person may do with a document stands in the design of Instar documents; if the two ever differ, the design counts and this paper is corrected.
