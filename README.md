# LLM Comparison Links

Bookmarkable [Artificial Analysis](https://artificialanalysis.ai) comparisons for models available in GitHub Copilot. Use the [recommendations](#recommended-settings) to pick a model and reasoning effort for your task and budget.

<!-- comparisons:start -->

**[Compare model defaults][defaults]** · **[Explore all 72 settings][all]**

The first link uses Copilot's default effort where available. The second includes every effort shared by Copilot and Artificial Analysis. Both URLs stay the same when the model list changes.

[![Artificial Analysis scatter plot of Intelligence Index against cost per task. Open the interactive default comparison.](data/comparison.png)][defaults]

Higher scores appear toward the top. Lower costs appear on the left. Faded dots are reference points.

## Recommended settings

Each row picks the highest displayed Intelligence Index score within the suggested budget per task. Ties go to the cheaper setting.

| Task | Budget | Model | Effort | Index | Cost/task |
| :--- | ---: | :--- | :--- | ---: | ---: |
| Extraction and classification | $0.06 | GPT-6 Luna | Medium | 16 | $0.0524 |
| Documentation and routine edits | $0.20 | GPT-6.1 Terra | Medium | 34 | $0.20 |
| Everyday coding | $0.50 | GPT-6.2 Sol | Medium | 48 | $0.47 |
| General development | $0.75 | GPT-6.2 Sol | Xhigh | 52 | $0.73 |
| Complex implementation | $1.25 | GPT-6.2 Sol | Max | 54 | $1.14 |
| Architecture and debugging | $2.50 | GPT-6.3 Astra | High | 58 | $2.40 |
| Difficult investigations | $3.50 | GPT-6.3 Astra | Xhigh | 59 | $3.39 |
| Highest available score | No limit | GPT-6.3 Astra | Max | 61 | $9.33 |

Costs are benchmark averages in USD. Your Copilot bill depends on usage and pricing. Coding makes up [25% of the index](https://artificialanalysis.ai/methodology/intelligence-benchmarking), so test these settings on your own tasks.

<details>
<summary>Default scores and coverage (11 of 16 models plotted)</summary>

| Model | Effort | Index | Cost/task |
| :--- | :--- | ---: | ---: |
| GPT-6 Luna | Medium | 16 | $0.0524 |
| GPT-6.1 Terra | Medium | 34 | $0.20 |
| Claude Haiku 5.5 | Medium | 22 | $0.46 |
| GPT-6.2 Sol | Medium | 48 | $0.47 |
| Claude Sonnet 5.6 | Medium | 49 | $0.74 |
| Gemini Helium | Medium | 40 | $0.91 |
| Claude Sonnet 5.5 | Medium | 28 | $0.94 |
| Gemini 4 Hydrogen | Medium | 36 | $0.95 |
| GPT-6.3 Astra | Medium | 54 | $1.20 |
| Claude Opus 5.5 | Medium | 45 | $2.91 |
| Gemini 4 Neon | Medium | 51 | $3.58 |

Artificial Analysis plots 53 of 72 selected settings with both a score and a cost.

Default selections without a plotted result: `claude-sonnet-5-medium`, `gpt-5-3-codex`, `gpt-5-6-luna-medium`, `gpt-5-6-sol-medium`, `mai-code-2`.

16 of 17 Copilot models matched.

Missing from the comparison: mai-code-2-flash.

Default effort unavailable, using another setting: gpt-5.3-codex, mai-code-2.

</details>

<!-- comparisons:end -->

[defaults]: https://oliveiram1.github.io/llm-comparison-links/
[all]: https://oliveiram1.github.io/llm-comparison-links/all/

## Refresh the comparison

Run `@refresh-models` in OpenCode or `/refresh-models` in Copilot CLI. The [refresh skill](.agents/skills/refresh-models/SKILL.md) uses your signed-in account, checks both charts in Chrome and updates the screenshot and tables. It commits and pushes changes to your current branch. GitHub Pages updates both bookmark URLs when the changes reach `main`.

<details>
<summary>Preview locally without publishing</summary>

Use Node.js 24 or later, Google Chrome and a signed-in GitHub Copilot CLI. Run these commands from the repository root:

```sh
npm ci
npm test
npm run refresh
git diff --stat
```

Review this README, the [chart screenshot](data/comparison.png), the [model list](data/models.json) and the redirects in `index.html` and `all/index.html`.

</details>
