---
name: pre-push-tests
description: Maintain JobAgent pre-push checks for tests, builds, and sensitive data in outgoing commits.
---

# JobAgent pre-push checks

Use this skill when configuring, troubleshooting, or preparing a push for either JobAgent repository.

The skill documents the procedure; it does not execute automatically. The executable `.githooks/pre-push` hook invokes the scanner and test commands to enforce the checks.

## What runs before a push

The backend and frontend are separate Git repositories. Each repository has a tracked hook at `.githooks/pre-push`.

- Both hooks scan the commits being pushed for `.env` files, private-key/credential filenames, private-key blocks, and common credentials such as cloud, GitHub/GitLab, npm, Google, OpenAI, Stripe, Slack, database, bearer-token, and API-key assignments. They scan outgoing commit history, so adding a secret and deleting it in a later commit still blocks the push.
- Backend: runs `npm test` from the backend repository. The test script builds the NestJS application and runs all backend specs.
- Frontend: runs `npm test`, then `npm run build` from the frontend repository.
- Any detected sensitive file or value, test failure, or build failure stops the push and identifies the affected file without printing its contents. A successful run lets Git continue the push.

## Enable the hook

Git does not activate a hook merely because its file is committed. Configure each local clone once from its repository root:

```sh
git config core.hooksPath .githooks
```

Run this in both the backend and frontend repositories. Verify with:

```sh
git config --get core.hooksPath
```

It should print `.githooks`.

## Run checks manually

Before pushing, the same checks can be run directly:

```sh
# Backend repository
npm test

# Frontend repository
npm test
npm run build
```

Fix failing tests or build errors, then retry the push. Do not bypass the hook with `git push --no-verify`.

If the secret scanner blocks a push, remove the credential from every outgoing commit; deleting it only in a later commit is not sufficient. Revoke or rotate any credential that may already have been exposed, and never paste its value into a commit, issue, or chat. `.env` and `.env.*` files are ignored by Git by default; `.env.example`, `.env.sample`, and `.env.template` are allowed by filename, but actual secret-like values in them are still detected.

## Scope and limitations

This local scanner checks common secret formats and filenames; it cannot guarantee detection of every arbitrary or encoded credential. The hook runs only in clones where `core.hooksPath` is configured and can be bypassed with `--no-verify`. For additional server-side protection, enable GitHub secret scanning and push protection where available, and require CI through branch protection or a repository ruleset.
