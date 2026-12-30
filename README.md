# LLM Comparison Links

Bookmarkable [Artificial Analysis](https://artificialanalysis.ai) comparisons for Ingka / IKEA coworkers. Each refresh automatically filters the charts to the models available to our GitHub Copilot account. Use the [model recommendations](#model-recommendations) to pick a model and reasoning effort for your task.

<!-- comparisons:start -->

> [!TIP]
> **Bookmark these links.** The URLs stay the same as the catalog changes.

## 🔖 [Compare model defaults][defaults]

One setting per model, using Copilot's default reasoning effort where available. **11 of 16 selected models** have both a score and a cost on the chart.

## 🔖 [Compare all efforts][all]

Every reasoning effort available in both Copilot and Artificial Analysis. **53 of 72 selected settings** have both a score and a cost on the chart.

**Ingka / IKEA catalog as of December 30, 2026 (UTC):** 17 models available to the refresh account; 16 matched in Artificial Analysis.

**Excluded from both links (no match):** `mai-code-2-flash`.

## Model recommendations

Recommendations compare benchmark score and cost. Suggested tasks range from routine edits to complex work.

| Model | Recommendation | Suggested task |
| :--- | :--- | :--- |
| **GPT-6 Luna** | **Highly recommend** | Low complexity |
| **GPT-6.1 Terra** | **Highly recommend** | Low complexity |
| **GPT-6.2 Sol** | **Highly recommend** | Medium complexity |
| **GPT-6.3 Astra** | **Highly recommend** | Xhigh complexity |
| **Claude Sonnet 5.6** | **Recommend** | Medium complexity |
| **Gemini 4 Neon** | **Recommend** | Xhigh complexity |
| **Claude Haiku 5.5** | **Avoid** | Low complexity |
| **Claude Opus 5.5** | **Avoid** | Medium complexity |
| **Claude Sonnet 5.5** | **Avoid** | Medium complexity |
| **Gemini 4 Hydrogen** | **Avoid** | Medium complexity |
| **Gemini Helium** | **Avoid** | High complexity |
| `claude-sonnet-5` | **Not rated** | N/A |
| `gpt-5.3-codex` | **Not rated** | N/A |
| `gpt-5.6-luna` | **Not rated** | N/A |
| `gpt-5.6-sol` | **Not rated** | N/A |
| `mai-code-2` | **Not rated** | N/A |
| `mai-code-2-flash` | **Not rated** | N/A |

<details>
<summary>How to read the recommendations</summary>

- **Highly recommend:** No other setting scores higher at the same or lower cost, or matches its score for less.
- **Recommend:** Reaches at least 85% of the best score at the same or lower cost, and no setting matches or beats its score for half the price or less.
- **Avoid:** No measured effort meets either recommendation standard.
- **Not rated:** None of the matched efforts has both a score and a cost on the chart.

For each model, the suggestion uses the cheapest effort in its best rating that scores at least 85% of the model's highest score at that rating.

**Suggested task** is a rough guide based on the Index: **Low complexity** for routine edits (below 40), **Medium complexity** for everyday coding (40 to under 50), **High complexity** for complex work (50 to under 55), and **Xhigh complexity** for the most demanding work (55 or higher).

</details>

Costs are benchmark averages in USD. Your Copilot bill depends on usage and pricing. Coding makes up [25% of the index](https://artificialanalysis.ai/methodology/intelligence-benchmarking), so test these settings on your own tasks.

<details>
<summary>View the default chart and scores</summary>

[![Artificial Analysis scatter plot of Intelligence Index against cost per task. Open the interactive default comparison.](data/comparison.png)][defaults]

Higher scores appear toward the top. Lower costs appear on the left. Faded dots are reference points.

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

**Selected defaults without a plotted result:** `claude-sonnet-5-medium`, `gpt-5-3-codex`, `gpt-5-6-luna-medium`, `gpt-5-6-sol-medium`, `mai-code-2`.

**Using a fallback effort:** `gpt-5.3-codex`, `mai-code-2`.

</details>

<!-- comparisons:end -->

[defaults]: https://oliveiram1.github.io/llm-comparison-links/
[all]: https://oliveiram1.github.io/llm-comparison-links/all/

## How to update the table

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
