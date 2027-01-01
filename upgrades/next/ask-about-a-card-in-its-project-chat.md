# A card without a chat of its own leads to its project’s chat

## What Changed

An opened card without a conversation of its own has the button **Ask in project chat** at its end. It opens the chat of the card’s project, with a question that names the card in the field. The button appears only if the project is one the reader may see, its chat can be read, and the browser may write there.

## What to Tell Your User

A card without a chat of its own has a button that opens its project’s chat with your question ready to send.

## Summary of New Capabilities

None. This is a correction.

## Evidence

The six listed cases show this before the merge. After the installation the session that ordered it opens one card without a chat on a running dashboard, looks for the question in the field and sends nothing. Six cases fail without the change: the question is about the opened card and typed text stays; no button for a hidden, missing or mismatched chat; the card’s own chat comes first; no button where the browser cannot write; none for Slack or for an empty answer while a machine is away; and an answer that arrives after the reader has opened another card changes nothing.
