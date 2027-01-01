# The hourly copy of an agent's files says honestly which changes were signed and checked

## What Changed

Changes are signed also where the usual signing program refuses the machine key, and the record of each hourly copy names the result for every incoming change. If Git cannot list the incoming changes, the whole check is recorded as unchecked.

## What to Tell Your User

Your agent keeps its files equal between its computers. It now writes down honestly which of these changes carried a known signature. If Git cannot list the incoming changes, the whole check is recorded as unchecked. Nothing is stopped because of it. You do not need to change anything.

## Summary of New Capabilities

The record of each copy says for every incoming change: verified, unsigned, failed or unchecked. If Git cannot list the incoming changes, the whole check is recorded as unchecked.

## Evidence

Four cases failed on the code before this change: signing with the original key, a pull without a list of computers, a pull with one unreadable key, and a pull with signed, unsigned and foreign changes. With the change all four give the answer that is right for them. Cases with real throwaway repositories and invented keys: the original key with a program that refuses it, then a working one again; no list of computers; one key that cannot be read; signed, unsigned, foreign and altered changes; a removed computer; a verifier that cannot read its list.
