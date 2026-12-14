# Links read from real tool output are no longer refused before a message goes out

## What this is

Before an agent sends a message to a person, a small check reads the message and looks for common mistakes. One of them is a made-up link: a model can invent a plausible address from a project name, and a person who taps it lands somewhere wrong or unsafe. So the check flags any link whose host is not on a fixed list of well-known services and the agent's own tunnel.

The check's own words say what it is meant to test: the link "appeared in actual tool output in THIS session". In practice it could not see the session at all. It only saw the message. So a true link that the agent had just read from a project record, and even fetched successfully, was refused on its host name alone. On 13 Dec this happened twice to a request to the owner, and the link was dropped from the request, which breaks the rule that every request carries its link.

## What changes

The message hook already receives an event from Claude Code that names the session's transcript file. It now hands that path to the check. Before flagging an unfamiliar link, the check looks through the transcript's tool results for that exact link. If it is there, the link is accepted.

## What still gets flagged

- A link that is only in the agent's own writing, since that is where an invented link would come from.
- A link that only a helper agent or another session reported, since those reports are also model-written.
- A link that only shows up because an earlier refusal quoted it back.
- A link that is only the start of a longer link in tool output, so a shortened or altered address is not credited.
- Any link when there is no transcript, the transcript cannot be read, or the credit step fails. In those cases the check behaves exactly as it did before.

## What it does not do

It never opens, resolves or fetches a link. An earlier change removed network access from this check on purpose, because a request made on a message's say-so can reach private addresses inside the network. That stays as it is.

## Decision for the reader

There is nothing to decide. This is a correction that makes the check do what it already says it does. It can be undone with one revert.
