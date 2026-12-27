# The whole dashboard on a linked computer

## What Changed

A computer linked with the phone can open the whole dashboard without a PIN, after one yes with Face ID. The sign-in page there offers “Open with your phone”.

## What to Tell Your User

On a computer you have linked with your phone, open the dashboard and press “Open with your phone”. Your phone shows the request with the same key as the computer. Tap Approve and confirm with Face ID. The dashboard then opens there without a PIN until the link ends. Passwords, keys and pairings with other agents still ask for the PIN. Forget in the app ends the documents and the dashboard there at once.

## Summary of New Capabilities

Open the whole dashboard on a linked computer with one yes on the phone, without a PIN.

## Evidence

After the installation an owner’s phone in a simulator approves a real browser on a throwaway agent; every page of the dashboard is opened once, the agent is restarted with the page open, and Forget ends it. On the real server a linked computer is refused the dashboard until the owner’s phone approves with its Face ID key. The approval counts only for the key, the address, the end and the PIN that were shown. The answer never holds the agent’s shared token. Six kinds of pages give the same answer as with the PIN; passwords, pairings and the PIN itself ask for the PIN again, and that proof is worth nothing once the session is gone. Forget, Remove, the removal of the phone and a new PIN end every open page and stream, and setting the old PIN again brings nothing back. While the list of devices cannot be read, requests are refused and nobody is signed out.
