# README

A bookmarkable comparison link for AI models. The URL filters the charts on Artificial Analysis to models that are available for use. These charts help decide which models to use for a given task while optimizing for cost. 

<!-- comparisons:start -->

## Model Comparison Link

> [!TIP]
> **[Open the live comparison][comparison]**
>
> **Updated December 30, 2026 (UTC)**\
> 15 of 17 models included in comparison.
>
> [![Open the live comparison: Copilot model intelligence vs. cost per task](data/comparison.png)][comparison]
>
> Bookmark the live link. Its URL stays the same as the catalog changes.

The bookmark selects **Medium** and **Xhigh** for each model.


**Available in Copilot but omitted from the bookmark:** `mai-code-2`, `mai-code-2-flash`.

<!-- comparisons:end -->

[comparison]: https://oliveiram1.github.io/llm-comparison-links/

<details>
<summary>Local development</summary>

Use Node.js 24 or later, Google Chrome and a signed-in GitHub Copilot CLI. Run these commands from the repository root:

```sh
npm ci
npm test
npm run refresh
git diff --stat
```

`npm run refresh` updates the local files without committing or pushing. Review this README, the [chart image](data/comparison.png), the [model list](data/models.json), and the bookmark redirect in `index.html`.

To publish a refresh, run the [refresh skill](.agents/skills/refresh-models/SKILL.md) with `@refresh-models` in OpenCode or `/refresh-models` in Copilot CLI. It commits and pushes changes to your current branch. The live comparison updates when the changes reach `main`.

</details>
