---
name: refresh-models
description: Refreshes the Copilot comparison bookmark, catalog summary and chart image. Use only when the user explicitly requests a model refresh or preview.
disable-model-invocation: true
---

# Refresh the Copilot comparison

Run from the repository root. Use the existing Copilot CLI and Git sign-ins. Never request, print, or store tokens.

1. Run `git status -sb`. Stop before changing files if the branch is detached, has unrelated commits awaiting push, or the working tree is dirty. Check that `origin` is the intended repository. Use the account whose Copilot catalog should appear in the links.
2. Run `npm ci`, `npm test`, then `npm run refresh`. Chrome verifies the single bookmark, downloads the chart using **Download chart as image**, and reads the plotted scores and costs. Select only shared Medium and Xhigh efforts. Include whichever is available when only one matches, and omit models when neither matches. If any step fails, stop without publishing and explain the failure. If authentication expired, ask the user to sign in with `copilot login`.
3. If the script reports `No files updated` and the working tree is clean, report that the comparison is current and stop. A new date or differences in PNG rendering alone do not trigger an update. The first run without `data/benchmarks.json` records a baseline and refreshes the comparison together.
4. Review `git diff --stat` and `git diff -- data/models.json data/benchmarks.json index.html ingka/index.html`. Read `data/benchmarks.json` directly if it is new. Check the date, model count and omissions on the homepage and the selected and plotted settings counts in the refresh output. Open `data/comparison.png` and check the labels, axes and attribution. Stop for review if the image is obscured, the catalog or plotted coverage unexpectedly shrank, or a previously matched model lost all its variants. Never guess IDs or fill in missing scores or costs. For a preview, leave the changes for review without committing or pushing.
5. Otherwise, commit only `index.html`, `data/models.json`, `data/benchmarks.json`, `data/comparison.png` and `ingka/index.html` with the message `chore(refresh): update the Copilot comparison`. Push the current branch to the same branch on `origin`. Never force push, switch branches or bypass branch protections. If the push fails, keep the local commit and report why.
6. Report the branch, commit, bookmark, selected and plotted counts, additions, removals, and models omitted from the bookmark. On a feature branch, explain that GitHub Pages updates after merge.
