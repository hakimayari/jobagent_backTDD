---
name: pre-push-tests
description: Run and maintain the Git pre-push checks so failing backend or frontend tests block pushes to GitHub.
---

# JobAgent pre-push checks

Use this skill when configuring, troubleshooting, or preparing a push for either JobAgent repository.

## What runs before a push

The backend and frontend are separate Git repositories. Each repository has a tracked hook at `.githooks/pre-push`.

- Backend: runs `npm test` from the backend repository. The test script builds the NestJS application and runs all backend specs.
- Frontend: runs `npm test`, then `npm run build` from the frontend repository.
- A non-zero exit code stops the push and prints which check failed. A successful run lets Git continue the push.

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

## Scope and limitations

This is a local Git hook, not a GitHub server-side rule. It runs only in clones where `core.hooksPath` is configured and can be bypassed with `--no-verify`. For an enforced check on GitHub, add a CI workflow and require its check through branch protection or a repository ruleset.
