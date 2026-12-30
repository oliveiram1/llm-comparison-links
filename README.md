# LLM Comparison Links

A bookmarkable [Artificial Analysis](https://artificialanalysis.ai) comparison for Ingka / IKEA coworkers. Each refresh filters the chart to models available to our GitHub Copilot account.

<!-- comparisons:start -->

## 🔖 [Compare Copilot models][comparison]

> [!TIP]
> **Bookmark this link.** The URL stays the same as the catalog changes.

The bookmark selects **Medium** and **Xhigh** for each model where those efforts are available in both Copilot and Artificial Analysis. **21 of 28 selected settings** have both a score and a cost on the chart.

**Ingka / IKEA catalog as of December 30, 2026 (UTC):** 17 models available to the refresh account; 16 matched in Artificial Analysis.

**Only one bookmark setting:** `gemini-helium`, `gpt-5.3-codex`.

**Other efforts only (omitted from bookmark):** `mai-code-2`.

**No match in Artificial Analysis:** `mai-code-2-flash`.

<details>
<summary>View the chart and scores</summary>

[![Artificial Analysis scatter plot of Intelligence Index against cost per task. Open the interactive comparison.](data/comparison.png)][comparison]

Higher scores appear toward the top. Lower costs appear on the left. Faded dots are reference points.

Costs are benchmark averages in USD. Your Copilot bill depends on usage and pricing.

| Model | Effort | Index | Cost/task |
| :--- | :--- | ---: | ---: |
| GPT-6 Luna | Medium | 16 | $0.0524 |
| GPT-6 Luna | Xhigh | 21 | $0.16 |
| GPT-6.1 Terra | Medium | 34 | $0.20 |
| GPT-6.1 Terra | Xhigh | 41 | $0.46 |
| Claude Haiku 5.5 | Medium | 22 | $0.46 |
| GPT-6.2 Sol | Medium | 48 | $0.47 |
| GPT-6.2 Sol | Xhigh | 52 | $0.73 |
| Claude Sonnet 5.6 | Medium | 49 | $0.74 |
| Gemini Helium | Medium | 40 | $0.91 |
| Claude Sonnet 5.5 | Medium | 28 | $0.94 |
| Gemini 4 Hydrogen | Medium | 36 | $0.95 |
| GPT-6.3 Astra | Medium | 54 | $1.20 |
| Claude Haiku 5.5 | Xhigh | 31 | $1.33 |
| Claude Sonnet 5.6 | Xhigh | 57 | $2.84 |
| Claude Opus 5.5 | Medium | 45 | $2.91 |
| GPT-6.3 Astra | Xhigh | 59 | $3.39 |
| Gemini 4 Neon | Medium | 51 | $3.58 |
| Gemini 4 Hydrogen | Xhigh | 51 | $3.74 |
| Claude Sonnet 5.5 | Xhigh | 46 | $4.94 |
| Claude Opus 5.5 | Xhigh | 54 | $7.40 |
| Gemini 4 Neon | Xhigh | 59 | $10.81 |

**Selected settings without a plotted result:** `claude-sonnet-5-medium`, `claude-sonnet-5-xhigh`, `gpt-5-3-codex`, `gpt-5-6-luna-medium`, `gpt-5-6-luna-xhigh`, `gpt-5-6-sol-medium`, `gpt-5-6-sol-xhigh`.

</details>

<!-- comparisons:end -->

[comparison]: https://oliveiram1.github.io/llm-comparison-links/

## How to refresh the comparison

Run `@refresh-models` in OpenCode or `/refresh-models` in Copilot CLI. The [refresh skill](.agents/skills/refresh-models/SKILL.md) uses your signed-in account, checks the chart in Chrome, and updates the downloaded chart image and benchmark table. It commits and pushes changes to your current branch. The chart behind the bookmark updates when the changes reach `main`.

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
