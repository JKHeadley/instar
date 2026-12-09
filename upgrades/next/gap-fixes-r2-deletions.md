<!-- bump: patch -->
## What Changed
Seven switches and checks that guarded no real harm are removed. Settings no code read are gone (`multiMachine.sessionPool.commitmentCustodyTransfer`, the `parallelDev.phase: "enforce"` value). The class-closure lint, the outbound response review's LLM reviewers and the apprenticeship stall-coverage gate now only report; the deterministic credential-leak block still holds messages. The PromptGate relay that sent terminal prompts to a person is removed (those prompts are logged). The Jev job-completion audit (`intelligence.jevJobCompletionAudit`, its built-in job and `POST /jev-audit/batch`) is removed.

## What to Tell Your User
Some background checks that could hold up ordinary work or send you low-level questions have been removed, along with an unused audit that could send job output to an outside service. Nothing you rely on changes, and you do not need to do anything.

## Summary of New Capabilities
None. Old config keys for the removed features are ignored.

## Evidence
Round 1 review of each switch (g1-commitments.md, g7-gates.md): none named a real harm it prevents; the response review would have held about 35% of owner messages with no graded outcomes; zero apprenticeship instances have run; the class-closure flag never reached CI.
