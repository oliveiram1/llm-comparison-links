---
name: refresh-models
description: Refreshes and publishes this repository's two Artificial Analysis comparison links. Use only when the user explicitly requests a model refresh.
disable-model-invocation: true
---

# Refresh the Copilot comparisons

Run from the repository root. Use the existing Copilot CLI and Git sign-ins. Never request, print, or store tokens.

1. Run `git status -sb`. Stop before changing files if the branch is detached, has unrelated commits awaiting push, or the working tree is dirty. Check that `origin` is the intended repository. Use the account whose Copilot catalog should appear in the links.
2. Run `npm ci`, `npm test`, then `npm run refresh`. The script uses local Chrome to check the model picker and both URLs. If any step fails, stop without publishing and explain the failure. If authentication expired, ask the user to sign in with `copilot login`.
3. Review `git diff --stat` and `git diff -- data/models.json README.md`. Report additions, removals, unmatched models and default effort fallbacks. If the list unexpectedly shrank or a previously matched model lost all its variants, stop for review. Never guess IDs or publish an empty comparison.
4. If unchanged, report that the links are current and stop. For a preview request, leave the diff for review without committing or pushing.
5. Otherwise, commit only `README.md`, `data/models.json`, `index.html`, and `all/index.html` with the message `Refresh Copilot comparison links`. Push the current branch to the same branch on `origin`. Never force push, switch branches or bypass branch protections. If the push fails, keep the local commit and report why.
6. Report the branch, commit and both links. On a feature branch, explain that the default README updates after merge.
