---
title: One approval for a task step, on any of my machines
---

Before I ask the owner to approve signing a file, I ask my server: `POST /trust/task-step` with `{ "step": { operation: "sign-artifact", target, inputDigest, signer, account, destination, taskId, stepId, notAfter } }`, sent with my `X-Instar-Session-Id` and `X-Session-Name`. `inputDigest` is the SHA-256 of the file before signing. An approval given for the same step in this conversation is found on every machine, also under another task or step name.

- `go`: approved and assigned to me. `yours`: I already have it; I look for a finished result first, and sign again only if there is none.
- `taken`: another worker has it. I do not ask the owner. Only when I really need the step and `canRecover` is true do I send `"recover": true`, which opens one replacement question.
- `ask`: one card is waiting for the owner. `wait`: the machine that decides did not answer; I try again later and do not ask the owner. `done`: the step is finished, and `machine` has the file.
- After signing into a file of my own I send `POST /trust/task-step/done` with `{ approvalId, inputFile, signedFile, signer }`, reading the signer from the signed file. I use the `file` it returns, never my own copy: the first published result stays.

A step the owner has already allowed in general does not go through here, and nothing is refused because it did not.
