# IKEA Copilot models

Compare intelligence and cost per task on Artificial Analysis.

<!-- comparisons:start -->
**[Compare one setting per model](https://artificialanalysis.ai/models?models=claude-haiku-5-5-medium%2Cclaude-opus-5-5-medium%2Cclaude-sonnet-5-medium%2Cclaude-sonnet-5-5-medium%2Cclaude-sonnet-5-6-medium%2Cgemini-4-hydrogen-medium%2Cgemini-4-neon-medium%2Cgemini-helium-medium%2Cgpt-5-3-codex%2Cgpt-5-6-luna-medium%2Cgpt-5-6-sol-medium%2Cgpt-6-luna-medium%2Cgpt-6-1-terra-medium%2Cgpt-6-2-sol-medium%2Cgpt-6-3-astra-medium%2Cmai-code-2#intelligence-index-vs-cost-per-task-chart)** · [Compare all 72 settings](https://artificialanalysis.ai/models?models=claude-haiku-5-5%2Cclaude-haiku-5-5-high%2Cclaude-haiku-5-5-low%2Cclaude-haiku-5-5-medium%2Cclaude-haiku-5-5-xhigh%2Cclaude-opus-5-5%2Cclaude-opus-5-5-high%2Cclaude-opus-5-5-low%2Cclaude-opus-5-5-medium%2Cclaude-opus-5-5-xhigh%2Cclaude-sonnet-5%2Cclaude-sonnet-5-5%2Cclaude-sonnet-5-5-high%2Cclaude-sonnet-5-5-low%2Cclaude-sonnet-5-5-medium%2Cclaude-sonnet-5-5-xhigh%2Cclaude-sonnet-5-6%2Cclaude-sonnet-5-6-high%2Cclaude-sonnet-5-6-low%2Cclaude-sonnet-5-6-medium%2Cclaude-sonnet-5-6-xhigh%2Cclaude-sonnet-5-high%2Cclaude-sonnet-5-low%2Cclaude-sonnet-5-medium%2Cclaude-sonnet-5-xhigh%2Cgemini-4-hydrogen%2Cgemini-4-hydrogen-high%2Cgemini-4-hydrogen-low%2Cgemini-4-hydrogen-medium%2Cgemini-4-neon%2Cgemini-4-neon-high%2Cgemini-4-neon-low%2Cgemini-4-neon-medium%2Cgemini-helium-high%2Cgemini-helium-low%2Cgemini-helium-medium%2Cgemini-helium-minimal%2Cgpt-5-3-codex%2Cgpt-5-6-luna%2Cgpt-5-6-luna-high%2Cgpt-5-6-luna-low%2Cgpt-5-6-luna-medium%2Cgpt-5-6-luna-non-reasoning%2Cgpt-5-6-luna-xhigh%2Cgpt-5-6-sol%2Cgpt-5-6-sol-high%2Cgpt-5-6-sol-low%2Cgpt-5-6-sol-medium%2Cgpt-5-6-sol-non-reasoning%2Cgpt-5-6-sol-xhigh%2Cgpt-6-1-terra%2Cgpt-6-1-terra-high%2Cgpt-6-1-terra-low%2Cgpt-6-1-terra-medium%2Cgpt-6-1-terra-xhigh%2Cgpt-6-2-sol%2Cgpt-6-2-sol-high%2Cgpt-6-2-sol-low%2Cgpt-6-2-sol-medium%2Cgpt-6-2-sol-xhigh%2Cgpt-6-3-astra%2Cgpt-6-3-astra-high%2Cgpt-6-3-astra-low%2Cgpt-6-3-astra-medium%2Cgpt-6-3-astra-xhigh%2Cgpt-6-luna%2Cgpt-6-luna-high%2Cgpt-6-luna-low%2Cgpt-6-luna-medium%2Cgpt-6-luna-non-reasoning%2Cgpt-6-luna-xhigh%2Cmai-code-2#intelligence-index-vs-cost-per-task-chart)

16 of 17 Copilot models matched.

Missing from the comparison: mai-code-2-flash.

Default effort unavailable, using another setting: gpt-5.3-codex, mai-code-2.
<!-- comparisons:end -->

The first link uses Copilot's default reasoning effort where available. The second includes every effort that both Copilot and Artificial Analysis offer. Some selected models may lack a score or a cost on the chart.

Prices come from Artificial Analysis. We assume they match Copilot rates for comparison purposes. Your bill can vary with usage and discounts.

## Refresh the links

Open this repo in OpenCode and type `@refresh-models`, or use `/refresh-models` in Copilot CLI. The [skill](.agents/skills/refresh-models/SKILL.md) uses the signed-in Copilot account's model list. It checks both links in Chrome, then commits and pushes changes to the current branch. The links update on the repository homepage when the changes reach `main`.

For a local preview without publishing, use Node.js 24 or later, Google Chrome, and a signed-in GitHub Copilot CLI:

```sh
npm ci
npm test
npm run refresh
git diff
```

The refresh reads only the model picker on the benchmark site. It updates this README, the [model list](data/models.json), and the optional static redirects at `/` and `/all/`. No scheduled job or hosting setup is required.
