# Side-effects review for pre-push live main range

Version slug is pre-push-live-main-range. Author is Echo (Small Failures). This Tier 1 change touches the local pre-push hook and gate, plus their unit tests. The Mac Mini focused proof passed: tsc and the destructive-call lint both clean, and 39 of 39 tests in tests/unit/pre-push-gate.test.ts.

## Decision and scope

The gate decides which files a push changes by comparing it with this copy's record of main. A stale record blamed a branch for files main had gained since (Laptop lane, 6 Dec 2026). For a push whose effective destination is the public instar repository on GitHub, the gate now reads GitHub's main live and uses it as the base. It uses that main only when this copy holds the commit and the commit contains every local main record proven to track the same repository. The hook passes git's own remote name and effective push URL, after any url rewrite or pushurl, and the gate classifies that URL as given. Every other destination keeps the previous behaviour.

## Over-block and under-block

The gate refuses a canonical push when GitHub cannot be read, reports no main, gives an unreadable answer, has a main this copy lacks, or has a main older than or diverged from the proven records. Each refusal says how to retry or fetch, so a push blocked by a short network fault proceeds after one retry. Under-block guard: the branch's own files are still charged against the live base, which a test checks. A stale alias that does not track the repository cannot move the base. There is no override switch.

## Signal and authority

The change narrows what the existing pre-push gate counts as the branch's own change. The gate's rules and their authority are unchanged, and no new decision point is added. [Signal and authority standard](../../docs/signal-vs-authority.md)

## Interactions and rollback

The live read runs `git ls-remote` against one constant URL with a 15-second timeout, from the system temp folder, with global and system git config and the repository environment variables removed, so no url rewrite or askpass helper can redirect or prompt it. It writes no ref, setting or agent state. Destination URLs never appear in output, because a URL can hold a credential; only the constant canonical URL appears, in a fetch hint. Reverting the two scripts restores the previous comparison with no migration or data repair.

## Second-pass review

**Second-pass reviewer:** Identity and Security Levels

Reviewer is Identity and Security Levels (echo-identity-and-security-levels). On the exact patch (sha256 6251b54e) they wrote: "Source review concurs: Husky forwards Git's resolved destination and the gate classifies it once, tracking refs use Git-resolved fetch URLs, the canonical read is isolated and strict, and destination URLs stay out of diagnostics. The real Git dry-run regression covers the production hook boundary." They recorded the green Mini proof for that patch. Publication concurrence waits on the final hooked commit, its tree and a fresh Turns GO.
