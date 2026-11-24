# IKEA Model Tracker

A static page that ranks the GitHub Copilot models we can use, by quality (Artificial Analysis Intelligence Index) and cost per benchmark task at our Copilot rates.

## How it works

- `data/models.json` is built by `scripts/model_cost_report.py` from the Artificial Analysis leaderboard. A GitHub Action rebuilds it every day.
- `data/rates.json` holds our Copilot rates from the in-app Language Models table. Update it by hand when that table changes. The daily build reads it.
- `data/recommendations.json` holds each model's status (yes, situational, try, avoid) and a short note. Edit it by hand.
- `index.html`, `app.js`, `style.css` are the site. There's no build step.

## Local preview

```
python3 -m http.server 8000
```

Then open http://localhost:8000.

## Rebuild the data

```
python3 scripts/model_cost_report.py --out build --json data/models.json
```
