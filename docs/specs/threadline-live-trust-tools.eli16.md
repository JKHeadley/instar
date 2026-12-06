# Threadline trust tools use the running agent server

When you check a paired agent's trust setting from a session, the answer should match the setting the agent server uses to make decisions. This change makes the session's Threadline helper ask the running server for that answer. If you use an existing trust tool to request a change, the server validates and records it using the same rules it uses for other local Threadline clients.

The helper still provides the same tools. Sending messages, starting pairings, and creating invitations continue through their existing server routes. The dashboard still handles approval and denial when the operator needs to act. The change adds no network listener and no new way to approve a pairing.

If the local server is unavailable, the helper reports that it cannot check trust. If a trust change may already have reached the server but the response is lost, check the current setting when the server returns before repeating the request.
