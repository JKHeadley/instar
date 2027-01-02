- **Harm:** every release of this package needs a stored npm key. npm is ending that way: GitHub names 28 February 2027 as the target for direct publishing with such keys. From then on no release would go out. npm offers a connection to the release workflow instead, without a key. But npm says nothing when it refuses that connection and goes on with any key it finds, so nobody could tell from a successful release which way it took.
- **Smallest change:** one repository variable with three values: not set, candidate, both. One small script reads it for both release jobs. A step that uses the connection gets no key at all. No new service, no new workflow, no new key.
- **Left out on purpose:** with the variable not set, both releases go to npm exactly as before. The packing, the version numbers, the tags, the checks before a release and the signed statement are the same with every value.

# Side-Effects Review — Group: npm publishing way: one setting says which releases go to npm without a stored key

**Version / slug:** `group-npm-publishing-way`

**Change class:** capability — ladder: not applicable: a release setting of this repository with three fixed values, off until somebody sets it, and no agent runs it

## Summary of the change

scripts/npm-publish-way.sh reads the variable, names the way and refuses an unknown value or a key on the way without one. .github/workflows/publish.yml hands the key only to a step whose way uses it, and asks for a known value before the ordinary release installs anything. docs/signed-npm-candidates.md has the table, the steps before the switch and the way back.

## Composition

The single member is upgrades/side-effects/npm-publishing-way.md, with its plain record upgrades/side-effects/npm-publishing-way.eli16.md and its release fragment upgrades/next/npm-publishing-way.md.

## Decision-point inventory

One: which way a release takes. A person with the right to set repository variables decides it. The script only reads the value.

## 1. Over-block

A value other than candidate and both stops the release with a sentence that names the variable and the allowed values. Capital letters count.

## 2. Under-block

The check looks at the one variable through which the workflow hands over the key. It does not rule out unrelated credentials in local npm configuration. The public record of a version at npm shows afterwards which way it took, and the guide says how to read it.

## 3. Level-of-abstraction fit

Simplest sound route: the release workflow, because only there it can be decided whether a step gets the key at all.

## Framework generality

Nothing here depends on the framework: claude-code, codex-cli, gemini-cli and others get the same package.

## 4. Signal and authority

No right is added to anybody. A step on the way without a key holds less than before. See docs/signal-vs-authority.md.

## 4b. Judgment-point check

No judgment is made. No model call is added.

## 5. Interactions

A connection that already exists is tried first by npm also on the way with the key. So a release with the key proves nothing about the connection, and the guide says so. The other workflows that use the key are not touched.

## 6. External surfaces

One repository variable, INSTAR_NPM_TRUSTED_PUBLISHING. One script, scripts/npm-publish-way.sh, called by the two publishing steps and once early in the ordinary release. No route, no page, no setting of an agent.

## 7. Multi-machine posture

No machine does anything new. The setting works only where releases are made, on the hosted machines of the code host.

## 8. Rollback cost

Delete the variable, or set it to candidate when only ordinary releases fail, and start a new run. The stored key must still be valid for this. Reverting the commit has the same effect.

## Conclusion

Which releases go to npm without a stored key is one setting with three values, a refused connection can no longer hide behind a key, and with nothing set all is as before. The script reads one variable and starts no other program, so it adds no wait to a release. In a trial on 31 December 2026 the real npm 11.11.0 published an invented package to an invented registry on the same computer. With an accepted connection it used the short-lived key it got for it. With a refused connection and no key it stopped and sent nothing. With a refused connection and a key left in, it published with that key and said nothing about it.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. After both ways have been proven and the agreed time for going back has passed, a second small change takes the variable and the key out.

## Evidence pointers

tests/unit/publish-job-npm-version.test.ts, tests/unit/signed-candidate-release.test.ts. The script reads one variable and starts no other program, so it adds no wait to a release. In a trial on 31 December 2026 the real npm 11.11.0 published an invented package to an invented registry on the same computer. With an accepted connection it used the short-lived key it got for it. With a refused connection and no key it stopped and sent nothing. With a refused connection and a key left in, it published with that key and said nothing about it.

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

## Second-pass review

**Reviewer:** Identity and Security, on 31 December 2026. It agreed to the form before anything was written and read the finished code. It wrote none of the change, the cases or this record.

**Verdict:** PASS

1. Before the build, Identity and Security asked for one variable that covers both ways, for a clear stop on any other value, for no key at all on the way without one, and for a case about the candidate that starts by itself while ordinary releases are held. All four are in.
2. In the code it checked both workflow paths, the held candidate job, the script that calls npm and the shared script, and ran twenty checks of its own on the shared script with empty or invented values.
3. Its limits, word for word: "This covers the workflow's NODE_AUTH_TOKEN path. It does not prove registry acceptance or rule out unrelated credentials in local npm configuration. Test each release path independently before changing policy."
