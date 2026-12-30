# LLM Comparison Links

Bookmarks for model comparisons. Each link keeps the same address as its model list changes.

<!-- comparisons:ingka:start -->

## IKEA Copilot subscription

Compare model intelligence and cost per task on Artificial Analysis.

**[Open IKEA Copilot comparison][ikea-bookmark]**

**15 of 17 models** · Updated December 30, 2026 UTC

Medium and Xhigh reasoning settings where available. Omitted: `mai-code-2`, `mai-code-2-flash`.

[![Copilot model intelligence vs. cost per task](data/comparison.png)][ikea-bookmark]

<details>
<summary>URL details</summary>

**Proxy URL (bookmark this)**

```text
https://oliveiram1.github.io/llm-comparison-links/ingka/
```

**Current destination**

```text
https://artificialanalysis.ai/models?models=claude-haiku-5-5-medium%2Cclaude-haiku-5-5-xhigh%2Cclaude-opus-5-5-medium%2Cclaude-opus-5-5-xhigh%2Cclaude-sonnet-5-medium%2Cclaude-sonnet-5-xhigh%2Cclaude-sonnet-5-5-medium%2Cclaude-sonnet-5-5-xhigh%2Cclaude-sonnet-5-6-medium%2Cclaude-sonnet-5-6-xhigh%2Cgemini-4-hydrogen-medium%2Cgemini-4-hydrogen%2Cgemini-4-neon-medium%2Cgemini-4-neon%2Cgemini-helium-medium%2Cgpt-5-3-codex%2Cgpt-5-6-luna-medium%2Cgpt-5-6-luna-xhigh%2Cgpt-5-6-sol-medium%2Cgpt-5-6-sol-xhigh%2Cgpt-6-luna-medium%2Cgpt-6-luna-xhigh%2Cgpt-6-1-terra-medium%2Cgpt-6-1-terra-xhigh%2Cgpt-6-2-sol-medium%2Cgpt-6-2-sol-xhigh%2Cgpt-6-3-astra-medium%2Cgpt-6-3-astra-xhigh#intelligence-index-vs-cost-per-task-chart
```

</details>

[ikea-bookmark]: https://oliveiram1.github.io/llm-comparison-links/ingka/

<!-- comparisons:ingka:end -->

### Refresh the IKEA comparison

Use Node.js 24 or later, Google Chrome, and a signed-in GitHub Copilot CLI. From the repository root:

```sh
npm ci
npm test
npm run refresh
git diff --stat
```

`npm run refresh` updates this README, the [chart image](data/comparison.png), the [model list](data/models.json), and the [IKEA redirect](ingka/index.html) locally.

To commit and push a refresh, run the [refresh skill](.agents/skills/refresh-models/SKILL.md) with `@refresh-models` in OpenCode or `/refresh-models` in Copilot CLI. The live comparison updates when the changes reach `main`.
