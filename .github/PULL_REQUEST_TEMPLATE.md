## Description

What does this PR do? Why is it needed?

## ELI16

<!-- Gate: write at least 200 characters of plain-English explanation for a non-expert; comments do not count. -->

## UX Impact

<!-- Gate for user-facing paths: name who sees the change, describe the user-visible first contact, and quote an exact string from the diff. -->

## Change class

Keep exactly one of these lines (docs/specs/fix-classification.md). It is required when the PR
changes anything that ships; safe-merge checks it at merge time.

Change class: correction — corrects: <fb-…, topic:<id>#<msg>, CMT-…, WC-…, an issue or run URL, or observed: …> — surface: <what the user sees being fixed>
Change class: capability — ladder: <dark: <key> | entry: <id> | not applicable: <reason>>
Change class: no-behaviour-change — <reason>

A reviewer who doubts the class asks for the `class-challenged` label; the PR then ships as a
capability behind a measured `dark:` key.

## Checklist

- [ ] I have read the [CONTRIBUTING](../CONTRIBUTING.md) guide
- [ ] My code follows the project's style (TypeScript strict mode)
- [ ] I have added tests for my changes (if applicable)
- [ ] `npm test` passes locally
- [ ] `npm run build` passes locally
- [ ] I have updated documentation (if applicable)
