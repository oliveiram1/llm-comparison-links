---
name: model-cost-report
description: Generate a GitHub Copilot model cost and quality report from live GitHub Copilot pricing and Artificial Analysis benchmarks, with a markdown table and an SVG cost-vs-quality chart. Use when the user asks to check Copilot model prices, compare model cost or quality, find the cheapest good model, refresh the model cost reference, or update the cost gist.
---

# model-cost-report

Builds a cost/quality report for GitHub Copilot models. One script fetches
both sources, joins them, and writes `report.md` and `report.svg`.

## When to use

- "check the model prices", "what do these models cost on Copilot"
- "which model is the best value", "cost vs quality"
- "refresh the model cost report" or "update the cost reference"

## Run it

```bash
python3 ~/.config/opencode/skills/model-cost-report/scripts/model_cost_report.py \
  --out "<output dir>"
```

- `--out` is required. Use a dated folder, for example `~/Desktop/model-cost-YYYY-MM-DD`, or the session temp directory.
- `--models "Claude Haiku 5.5" "GPT-6 Luna"` limits the report to specific Copilot model names. Names must match `rates.json` exactly.
- `--rates <file>` uses a different rate file, for example a new export.
- Requires Python 3 and internet access. No API keys, no `gh` login, no extra packages.
- Update `rates.json` first if the user has a new in-app cost table or org billing export. Then run the script.

The script prints the two output paths. Read `report.md` and summarize it for the user. Open or attach `report.svg` if they want the chart.

## What the numbers mean

- **Copilot in / cached / out** is your org's billed rate per 1M tokens. It comes from `rates.json` in this skill, which holds the credit costs from the in-app Language Models table (1 credit = $0.01). Cached-input rates are the public docs values when available, because the in-app table doesn't show them. Update `rates.json` whenever the in-app table changes. Don't use the public docs as the billing source.
- **Index** is the Artificial Analysis Intelligence Index (higher is better).
- **AA $/task** is the Artificial Analysis cost per benchmark task at API token prices. It is a benchmark cost, not what Copilot bills. Use it to compare quality per dollar, not to predict the bill.
- **Frontier** marks models with no cheaper option that scores at least as well.
- **Speed** and **Min/task** come from Artificial Analysis.

## Caveats

- The Artificial Analysis page only publishes some reasoning-effort variants. Models with no published effort show `default`. Don't assume a missing variant exists.
- Models deprecated on Artificial Analysis are dropped from the scored table. The report lists Copilot models with no score at the bottom.
- The scripts parse the HTML of two public pages. If a parser error appears (`no pricing rows parsed` or `no Artificial Analysis records parsed`), the page format changed. Report that to the user and do not guess values.
- GitHub's pricing has promos with end dates (for example Gemini 3.8 Flash and MAI Code 2 promo rates). Check the report's dates against today before recommending a model.

## Updating the preset

If the user wants to apply a recommendation, edit `~/.config/opencode/oh-my-opencode-slim.json` under the target preset and run `python3 -m json.tool` on it to validate. Preset model changes apply to new sessions only.
