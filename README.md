# LLM Comparison Links

A bookmarkable [Artificial Analysis](https://artificialanalysis.ai) comparison for Ingka / IKEA coworkers. Each refresh filters the chart to models available to our GitHub Copilot account.

<!-- comparisons:start -->

## 🔖 [Compare Copilot models][comparison]

> [!TIP]
> **Bookmark this link.** The URL stays the same as the catalog changes.

The bookmark selects **Medium** and **Xhigh** for each model where those efforts are available in both Copilot and Artificial Analysis. **21 of 28 selected settings** have both a score and a cost on the chart.

**Ingka / IKEA catalog as of December 30, 2026 (UTC):** 17 models available to the refresh account; 16 matched in Artificial Analysis.

**Available in Copilot but omitted from the bookmark:** `mai-code-2`, `mai-code-2-flash`.

<!-- comparisons:end -->

[comparison]: https://oliveiram1.github.io/llm-comparison-links/

## How to refresh the comparison

Run `@refresh-models` in OpenCode or `/refresh-models` in Copilot CLI. The [refresh skill](.agents/skills/refresh-models/SKILL.md) uses your signed-in account, checks the chart in Chrome, and updates the catalog summary and downloaded chart image. It commits and pushes changes to your current branch. The chart behind the bookmark updates when the changes reach `main`.

<details>
<summary>Preview locally without publishing</summary>

Use Node.js 24 or later, Google Chrome and a signed-in GitHub Copilot CLI. Run these commands from the repository root:

```sh
npm ci
npm test
npm run refresh
git diff --stat
```

Review this README, the [chart image](data/comparison.png), the [model list](data/models.json), and the bookmark redirect in `index.html`.

</details>
