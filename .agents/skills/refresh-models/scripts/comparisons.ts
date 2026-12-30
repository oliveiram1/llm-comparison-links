import type { Model } from '@microsoft/copilot-sdk';

export const chart = 'intelligence-index-vs-cost-per-task-chart';
export const site = 'https://artificialanalysis.ai/models';

type CatalogEntry = Pick<Model, 'id' | 'policy' | 'supportedReasoningEfforts'>;
const bookmarkEfforts = ['medium', 'xhigh'];

export type Benchmark = {
  slug: string;
  model: string;
  effort: string;
  score: number;
  cost: number;
};

// The unsuffixed option can mean Max on one model and Xhigh on another.
export function baseEffort(label: string) {
  const effort = label.match(/(?:^|\()(non-reasoning|minimal|low|medium|high|xhigh|max)\b/i)?.[1].toLowerCase();
  return effort === 'non-reasoning' ? 'none' : effort;
}

export function compare(catalog: CatalogEntry[], options: Map<string, string>) {
  const models = catalog
    .filter(model => model.id !== 'auto' && model.policy?.state !== 'disabled')
    .sort((a, b) => a.id.localeCompare(b.id, 'en'));
  const bookmark: string[] = [];
  const matchedSlugs = new Set<string>();
  const unmatched: string[] = [];
  const singleBookmarkEffort: string[] = [];
  const otherEffortsOnly: string[] = [];

  for (const model of models) {
    const { id, supportedReasoningEfforts: efforts = [] } = model;
    if (!/^[a-z0-9][a-z0-9._-]*$/i.test(id)) throw new Error(`Unexpected Copilot ID: ${id}`);
    const base = id.toLowerCase().replace(/[._]/g, '-');
    const variants = new Map<string | undefined, string>();
    const label = options.get(base);
    if (label) {
      const effort = baseEffort(label);
      if (!effort || !efforts.length || efforts.includes(effort)) variants.set(effort, base);
    }
    for (const effort of efforts) {
      const slug = `${base}-${effort === 'none' ? 'non-reasoning' : effort}`;
      if (options.has(slug)) variants.set(effort, slug);
    }

    if (!variants.size) {
      unmatched.push(id);
      continue;
    }
    for (const slug of variants.values()) {
      if (matchedSlugs.has(slug)) throw new Error('Multiple Copilot entries matched the same option.');
      matchedSlugs.add(slug);
    }
    const selected = bookmarkEfforts.flatMap(effort => variants.get(effort) ?? []);
    bookmark.push(...selected);
    if (selected.length === 1) singleBookmarkEffort.push(id);
    if (!selected.length) otherEffortsOnly.push(id);
  }

  if (!matchedSlugs.size) throw new Error('No Copilot models matched the Artificial Analysis picker.');
  if (!bookmark.length) throw new Error('No Copilot models have a shared Medium or Xhigh setting for the bookmark.');
  return { ids: models.map(model => model.id), bookmark, unmatched, singleBookmarkEffort, otherEffortsOnly };
}

export function chartUrl(slugs: string[]) {
  const url = new URL(site);
  url.searchParams.set('models', slugs.join(','));
  url.hash = chart;
  return url.href;
}

function redirect(title: string, url: string) {
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta http-equiv="refresh" content="0; url=${url}">
  <title>${title} | LLM Comparison Links</title>
</head>
<body>
  <a href="${url}">${title} on Artificial Analysis</a>
</body>
</html>
`;
}

export function summary(result: ReturnType<typeof compare>) {
  const { ids, bookmark, unmatched, singleBookmarkEffort, otherEffortsOnly } = result;
  return [
    `${ids.length - unmatched.length} of ${ids.length} Copilot models matched. Bookmark contains ${bookmark.length} settings.`,
    unmatched.length && `Missing from the comparison: ${unmatched.join(', ')}.`,
    singleBookmarkEffort.length && `Only one bookmark setting: ${singleBookmarkEffort.join(', ')}.`,
    otherEffortsOnly.length && `No shared Medium or Xhigh setting: ${otherEffortsOnly.join(', ')}.`,
  ].filter(Boolean).join('\n\n');
}

export const chartImagePath = 'data/comparison.png';

function modelList(ids: string[]) {
  return ids.map(id => `\`${id}\``).join(', ');
}

function benchmarkTable(points: Benchmark[]) {
  const rows = points.toSorted((a, b) => a.cost - b.cost || b.score - a.score).map(({ model, effort, score, cost }) => {
    const price = cost.toLocaleString('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 4 });
    return `| ${model} | ${effort} | ${score} | ${price} |`;
  });
  return ['| Model | Effort | Index | Cost/task |', '| :--- | :--- | ---: | ---: |', ...rows].join('\n');
}

export function render(readme: string, result: ReturnType<typeof compare>, points: Benchmark[], catalogDate: Date) {
  const start = '<!-- comparisons:start -->';
  const end = '<!-- comparisons:end -->';
  const section = /<!-- comparisons:start -->[\s\S]*?<!-- comparisons:end -->/;
  if (!section.test(readme)) throw new Error('Missing comparison section in README.md');
  const url = chartUrl(result.bookmark);
  const bySlug = new Map(points.map(point => [point.slug, point]));
  const plotted = result.bookmark.flatMap(slug => bySlug.get(slug) ?? []);
  const missing = result.bookmark.filter(slug => !bySlug.has(slug));
  const date = catalogDate.toLocaleDateString('en-US', { dateStyle: 'long', timeZone: 'UTC' });
  const content = [
    start,
    '## 🔖 [Compare Copilot models][comparison]',
    '> [!TIP]\n> **Bookmark this link.** The URL stays the same as the catalog changes.',
    `The bookmark selects **Medium** and **Xhigh** for each model where those efforts are available in both Copilot and Artificial Analysis. **${plotted.length} of ${result.bookmark.length} selected settings** have both a score and a cost on the chart.`,
    `**Ingka / IKEA catalog as of ${date} (UTC):** ${result.ids.length} models available to the refresh account; ${result.ids.length - result.unmatched.length} matched in Artificial Analysis.`,
    result.singleBookmarkEffort.length && `**Only one bookmark setting:** ${modelList(result.singleBookmarkEffort)}.`,
    result.otherEffortsOnly.length && `**Other efforts only (omitted from bookmark):** ${modelList(result.otherEffortsOnly)}.`,
    `**No match in Artificial Analysis:** ${result.unmatched.length ? modelList(result.unmatched) : 'None'}.`,
    '<details>\n<summary>View the chart and scores</summary>',
    `[![Artificial Analysis scatter plot of Intelligence Index against cost per task. Open the interactive comparison.](${chartImagePath})][comparison]`,
    'Higher scores appear toward the top. Lower costs appear on the left. Faded dots are reference points.',
    'Costs are benchmark averages in USD. Your Copilot bill depends on usage and pricing.',
    benchmarkTable(plotted),
    missing.length && `**Selected settings without a plotted result:** ${modelList(missing)}.`,
    '</details>',
    end,
  ].filter(Boolean).join('\n\n');
  return {
    'README.md': readme.replace(section, () => content),
    'data/models.json': JSON.stringify(result.ids, null, 2) + '\n',
    'index.html': redirect('Compare Copilot models', url),
  };
}
