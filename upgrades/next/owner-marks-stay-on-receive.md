# The mark on the owner's own sign-ins stays in place when saved sign-ins arrive from another of the agent's computers

## What Changed

A sign-in that you marked as yours alone keeps its mark when your agent's computers exchange their saved sign-ins.

## What to Tell Your User

Nothing changes in what your agent may use. It still needs your own message for a sign-in that belongs to you alone.

## Summary of New Capabilities

None. An existing protection now also holds for marks that arrive in an unknown form.

## Evidence

One walk over the marks of a received batch in memory. No model call, no network, no extra reading or writing of the store. The cases go through the real route, the real encryption and two real throwaway stores with invented entries. They run for both ways of sending: the ordinary one, and the one that only fills in what is missing. One case sends marks written as one long name with dots: the mark that is there stays, nothing new appears, and the ordinary entry of the same batch arrives. The other sends a mixed batch with marks that are false, a list or a bare value, beside a good mark and an ordinary entry whose value is false. Only the good mark and the ordinary entry arrive, and a true mark sent later still finds its place. No real store was opened.
