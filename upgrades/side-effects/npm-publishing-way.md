# npm publishing way: one setting says which releases go to npm without a stored key: side effects

**Change class:** capability — ladder: not applicable: a release setting of this repository with three fixed values, off until somebody sets it, and no agent runs it

Tier 1. Runtime file: .github/workflows/publish.yml, scripts/npm-publish-way.sh, scripts/publish-npm-release.sh, docs/signed-npm-candidates.md. Test file: tests/unit/publish-job-npm-version.test.ts, tests/unit/signed-candidate-release.test.ts.

- **Harm removed.** Every release of this package needs a stored npm key. npm is ending that way: GitHub names 28 February 2027 as the target for direct publishing with such keys. From then on no release would go out. npm offers a connection to the release workflow instead, without a key. But npm says nothing when it refuses that connection and goes on with any key it finds, so nobody could tell from a successful release which way it took.
- **Smallest change.** One repository variable with three values: not set, candidate, both. One small script reads it for both release jobs. A step that uses the connection gets no key at all. No new service, no new workflow, no new key.
- **Left out on purpose.** With the variable not set, both releases go to npm exactly as before. The packing, the version numbers, the tags, the checks before a release and the signed statement are the same with every value.
- **Over-block and under-block.** Over-block: a misspelled value stops releases until it is corrected; that is wanted, because guessing would hide which way was used. Under-block: a key that somebody writes into the npm settings of the release machine by another road is not seen.
- **Failure.** If npm refuses the connection, the release stops and nothing is published. The version stays free, and the next run can publish it after the variable is set back.
- **Does the server wait?** Nothing waits for anything new.
- **Layer and authority.** No right is added to anybody. A step on the way without a key holds less than before. See docs/signal-vs-authority.md.
- **Multi-machine posture.** No machine does anything new. The setting works only where releases are made, on the hosted machines of the code host.
- **External surfaces.** One repository variable, INSTAR_NPM_TRUSTED_PUBLISHING. One script, scripts/npm-publish-way.sh, called by the two publishing steps and once early in the ordinary release. No route, no page, no setting of an agent.
- **Rollback.** Delete the variable, or set it to candidate when only ordinary releases fail, and start a new run. The stored key must still be valid for this. Reverting the commit has the same effect.
- LIVE: on with the installation.

## Seen before

- **Searched:** the release workflow, both publishing steps, the script that calls npm, every test that reads one of them, the other workflows that use the key, and the source of npm itself.
- **Found:** both release jobs already run on a Node and an npm that can use the connection, and both may prove who they are. Only the key stood in the way of knowing whether it works.
- **Reused:** the two publishing steps, their retry and their checks stay as they are.
- **Not a repeat:** the planned cases fail without the change.
- **Honest limit:** no test here proves that npm accepts the connection. Only a real release does, one for each of the two ways.

## Constitution check

One completed run on 31 December 2026 at 12:35 Pacific, 113 standards, three possible points. The first one changed the guide. The other two are answered.

- **Does a successful release show which way it took (Verify the State, Not Its Symbol)?** Not by itself, and that was missing. npm records it: a version that came over the connection names a trusted publisher in the public record of the version, one that came with a key names none. Looked up on 31 December 2026 for two other packages that use the connection and for one version of this one. The guide now has the one command, and each of the two ways counts as proven only after it was read there. Other keys in the npm settings: a hosted machine starts empty, the only settings file is the one the release job writes, it holds nothing but a reference to the variable that is left empty, and the repository has no such file.
- **Why is there no value for ordinary releases alone (Judgment Within Floors)?** The values follow the order of the proof: the candidate first, because it reaches nobody by itself, then both. If the candidate had to go back while ordinary releases work, the variable is deleted and both use the key again. That costs nothing as long as the key is valid. A fourth value would be one more state that has to be tried with a real release.
- **Is the removal of the key put off (No Deferrals)?** It cannot be part of this change: the key is the way back until both ways have been proven with real releases. The removal is ordered with this change as its second step and ends the variable as well.

## Framework generality

Nothing here depends on the framework: claude-code, codex-cli, gemini-cli and others get the same package.
