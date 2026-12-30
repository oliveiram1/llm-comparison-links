# LLM Comparison Links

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

<details>
<summary>URL details</summary>

**Proxy URL (stable bookmark):**

```text
https://oliveiram1.github.io/llm-comparison-links/
```

**Destination URL (this revision):**

```text
https://artificialanalysis.ai/models?models=claude-haiku-5-5-medium%2Cclaude-haiku-5-5-xhigh%2Cclaude-opus-5-5-medium%2Cclaude-opus-5-5-xhigh%2Cclaude-sonnet-5-medium%2Cclaude-sonnet-5-xhigh%2Cclaude-sonnet-5-5-medium%2Cclaude-sonnet-5-5-xhigh%2Cclaude-sonnet-5-6-medium%2Cclaude-sonnet-5-6-xhigh%2Cgemini-4-hydrogen-medium%2Cgemini-4-hydrogen%2Cgemini-4-neon-medium%2Cgemini-4-neon%2Cgemini-helium-medium%2Cgpt-5-3-codex%2Cgpt-5-6-luna-medium%2Cgpt-5-6-luna-xhigh%2Cgpt-5-6-sol-medium%2Cgpt-5-6-sol-xhigh%2Cgpt-6-luna-medium%2Cgpt-6-luna-xhigh%2Cgpt-6-1-terra-medium%2Cgpt-6-1-terra-xhigh%2Cgpt-6-2-sol-medium%2Cgpt-6-2-sol-xhigh%2Cgpt-6-3-astra-medium%2Cgpt-6-3-astra-xhigh#intelligence-index-vs-cost-per-task-chart
```

</details>

[comparison]: https://oliveiram1.github.io/llm-comparison-links/

<!-- comparisons:end -->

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
