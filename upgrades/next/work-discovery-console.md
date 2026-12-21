# Upgrade Guide — vNEXT

<!-- bump: patch -->

## What Changed

The private Work page on development agents can search local app discussions and public Instar pull requests together. The words you type stay on the agent.

## What to Tell Your User

Open Work in your private console and use **Find earlier work**. Select a result to open the original message or pull request. Expand **Search coverage** to see what was checked. An empty result can mean a source was unavailable.

## Summary of New Capabilities

The search checks local app messages you can read and the public pull request inventory. It looks for the exact phrase first and can also match all meaningful terms across a pull request. It leaves other machines unsearched.

## Evidence

The test cases cover query validation, private access, session changes during a search, result links, coverage labels and the form served by the agent.
