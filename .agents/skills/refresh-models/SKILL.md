---
name: refresh-models
description: Refreshes the Copilot comparison bookmark, chart screenshot and model recommendations. Use only when the user explicitly requests a model refresh or preview.
disable-model-invocation: true
---

# Refresh the Copilot comparison

Run from the repository root. Use the existing Copilot CLI and Git sign-ins. Never request, print, or store tokens.

1. Run `git status -sb`. Stop before changing files if the branch is detached, has unrelated commits awaiting push, or the working tree is dirty. Check that `origin` is the intended repository. Use the account whose Copilot catalog should appear in the links.
2. Run `npm ci`, `npm test`, then `npm run refresh`. Chrome verifies the single bookmark and captures its chart. Select only shared Medium and Xhigh efforts. Include whichever is available when only one matches, and omit models when neither matches. The script reads every shared effort for the recommendations. If any step fails, stop without publishing and explain the failure. If authentication expired, ask the user to sign in with `copilot login`.
3. Review `git diff --stat` and `git diff -- data/models.json README.md`. Check the dated catalog, unmatched models and plotted counts below the bookmark. Open `data/comparison.png` and check the labels, axes and attribution. Stop for review if the image is obscured, the catalog or plotted coverage unexpectedly shrank, or a previously matched model lost all its variants. Never guess IDs or fill in missing scores or costs.
4. Check that the table lists every available model once, sorted by recommendation, with its suggested task complexity. The rating compares score and cost across the full chart. Keep the rules in [recommendations.ts](scripts/recommendations.ts) fixed during a refresh. Report changes to recommendations or suggested tasks. Mark models without a plotted setting as Not rated.
5. If unchanged, report that the comparison is current and stop. If only the catalog date advanced, say so. For a preview, leave the diff for review without committing or pushing.
6. Otherwise, commit only `README.md`, `data/models.json`, `data/comparison.png` and `index.html` with the message `Refresh Copilot comparison links`. Push the current branch to the same branch on `origin`. Never force push, switch branches or bypass branch protections. If the push fails, keep the local commit and report why.
7. Report the branch, commit, bookmark, selected and plotted counts, additions, removals, unmatched models, and models missing a Medium or Xhigh setting. On a feature branch, explain that the default README updates after merge.
