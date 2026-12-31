# LLM Comparison Links

Compare model intelligence and cost per task on Artificial Analysis. Each directory link redirects to the latest comparison, so you can keep the same bookmark as the model list changes.

[![Open the comparison directory](assets/open-directory.svg)](https://oliveiram1.github.io/llm-comparison-links/)

## Local development

Use Node.js 24 or later. From the repository root, install dependencies and run the tests:

```sh
npm ci
npm test
```

The site is static and needs no build step. To preview it with Python 3, run:

```sh
python3 -m http.server 8000 --bind 127.0.0.1
```

Open [the local directory](http://127.0.0.1:8000/).

### Refresh the IKEA Copilot comparison

The refresh requires Google Chrome and a signed-in GitHub Copilot CLI.

```sh
npm run refresh
git diff --stat
```

`npm run refresh` updates the [directory](index.html), [chart](data/comparison.png), [model list](data/models.json), and [IKEA redirect](ingka/index.html) locally.

To commit and push a refresh, run the [refresh skill](.agents/skills/refresh-models/SKILL.md) with `@refresh-models` in OpenCode or `/refresh-models` in Copilot CLI. GitHub Pages publishes changes from `main`.
