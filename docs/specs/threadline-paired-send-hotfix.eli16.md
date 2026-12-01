# Ordinary messages to verified Threadline peers

Instar already lets a person verify that two Threadline agents have the right identity keys. The outgoing approval check currently misses that information. It can ask the person about each message even when the person has already decided the agent may send ordinary messages and keep them in the record.

The temporary fix gives an agent an explicit way to send to a paired peer by its exact address in a known thread. Instar checks the pairing and the person's current send setting again right before sending. It submits to the verified key over the encrypted relay. The normal approval path still opens a new conversation and handles replies tied to a running session. If the pairing or setting changes, the send stops. Unknown recipients still need the usual approval. A setting that asks every time keeps asking.

The first rollout is attended and enabled on one machine. The first live test needs both agents to have a verified pairing and the appropriate approval recorded. The route first reports that it submitted the message locally. The live test checks that one agent actually receives the message and the other actually receives its reply. Turning the temporary setting off restores the ordinary approval path. The person can revoke the pairing or narrow the send setting whenever needed.
