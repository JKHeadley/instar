# Saving a document adds links to the documents it mentions

## What Changed

When the agent saves a document through the API, the server checks the addresses in the text and records eligible links once.

## What to Tell Your User

Saving a document adds links to the documents it mentions. Suppose a project note cites a planning document in bold and again in a table. Saving the note creates one connection to the plan.

## Summary of New Capabilities

Saving a document creates references to documents that the writer can see. Each save checks up to 50 new addresses.

## Evidence

Five cases cover formatted references, access checks, the limit per save and recovery after a failed link. The cases cover common formatting, longer paths, hidden targets, repeated saves and a second pass for the fifty-first link.
