# The fixer's related-tests check could not start

## What this is about

Instar has an automatic fixer. It takes a bug report, writes a fix in a locked-down copy of the code, and then runs checks before it opens a pull request. One of those checks runs every test that touches the files the fix changed.

## What went wrong

Before any test runs, the project's test setup loads a small language model from a cache folder in the computer's home folder. The fixer's sandbox deliberately blocks reading the home folder, because that is where sign-in files and other secrets live. So the setup failed at once and vitest reported "no tests". The fixer saw a failed run and rejected the fix, even though no test had actually failed.

It surfaced on 29 Nov. The first fix ever to reach this check was rejected this way, after it had passed every earlier check.

## What changes

The fixer's sandbox now allows reading exactly one more folder: that model cache. It cannot write there. The rest of the home folder is still blocked. The fixer also tells the test setup where that folder is, so the two always agree.

## Why this is safe

The cache holds a public model whose four files the test setup checks against fixed fingerprints. There are no secrets in it. The fixer's safety self-test (the canary) still proves that the home folder itself cannot be read.

## What you need to decide

Nothing. This repairs an existing check, and a revert undoes it.
