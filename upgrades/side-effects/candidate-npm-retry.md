# Side-effects review — signed candidate retries its dependency installs

**Date:** 2026-12-11
**Author:** Echo, Safe Build Updates

Change class: correction — corrects: https://github.com/JKHeadley/instar/actions/runs/48758654996 — surface: signed candidate build no longer needs a hand re-run after one registry timeout

## Summary

`.github/workflows/publish.yml` only. The prepare-candidate job's `npm ci` and the verify-candidate job's smoke `npm install` now run inside the same bounded loop the stable publish job already uses: three tries, 15 s then 30 s apart; after the third failure the step fails with npm's own exit status. On 11 Dec the candidate's first attempt failed on ETIMEDOUT fetching the onnxruntime-node binary and needed a session to re-run the job.

## 1. Over-block

None added. A step that failed before still fails, after at most 45 s of extra waiting.

## 2. Under-block

The retry wraps only dependency installation. The source-sha check, the stable-base check, the build, packing, the native-artifact check, the sha512 verify and the smoke version check run unchanged after it. `npm ci` starts from a clean `node_modules` on every try, so a half-finished try leaves nothing behind. The smoke install still installs the verified tarball by path.

## 3. External surfaces

No new route, config, secret, permission or write. Each retry prints a GitHub warning line naming the attempt.

## 4. Rollback

Reverting the commit restores the single try.

## Second-pass review

**Reviewer:** Echo, Identity

**CONCUR:** The retries can repeat dependency downloads, but they do not bypass candidate checks. The build, pack, native-artifact validation and sha512 verification still run, and the smoke job verifies the tarball before installing it by path with lifecycle scripts disabled. Three failed attempts still fail the job. I also confirmed the EchoOfDawn publisher token's GitHub login and OAuth scopes without exposing the token: login `EchoOfDawn`; scopes include `workflow` (and `repo`).
