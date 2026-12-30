import type { Model } from '@microsoft/copilot-sdk';

export const chart = 'intelligence-index-vs-cost-per-task-chart';
export const site = 'https://artificialanalysis.ai/models';
const bookmarkUrl = 'https://oliveiram1.github.io/llm-comparison-links/';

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
  const omitted: string[] = [];
  let matchedModelCount = 0;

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

    if (variants.size) matchedModelCount++;
    for (const slug of variants.values()) {
      if (matchedSlugs.has(slug)) throw new Error('Multiple Copilot entries matched the same option.');
      matchedSlugs.add(slug);
    }
    const selected = bookmarkEfforts.flatMap(effort => variants.get(effort) ?? []);
    bookmark.push(...selected);
    if (!selected.length) omitted.push(id);
  }

  if (!matchedSlugs.size) throw new Error('No Copilot models matched the Artificial Analysis picker.');
  if (!bookmark.length) throw new Error('No Copilot models have a shared Medium or Xhigh setting for the bookmark.');
  return { ids: models.map(model => model.id), bookmark, matchedModelCount, omitted };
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
  const { ids, bookmark, matchedModelCount, omitted } = result;
  return [
    `${matchedModelCount} of ${ids.length} Copilot models matched in Artificial Analysis. Bookmark contains ${bookmark.length} settings.`,
    omitted.length && `Available in Copilot but omitted from the bookmark: ${omitted.join(', ')}.`,
  ].filter(Boolean).join('\n\n');
}

export const chartImagePath = 'data/comparison.png';

function modelList(ids: string[]) {
  return ids.map(id => `\`${id}\``).join(', ');
}

export function render(readme: string, result: ReturnType<typeof compare>, catalogDate: Date) {
  const start = '<!-- comparisons:start -->';
  const end = '<!-- comparisons:end -->';
  const section = /<!-- comparisons:start -->[\s\S]*?<!-- comparisons:end -->/;
  if (!section.test(readme)) throw new Error('Missing comparison section in README.md');
  const url = chartUrl(result.bookmark);
  const includedModelCount = result.ids.length - result.omitted.length;
  const date = catalogDate.toLocaleDateString('en-US', { dateStyle: 'long', timeZone: 'UTC' });
  const content = [
    start,
    '## Model Comparison Link',
    [
      '> [!TIP]',
      '> **[Open the live comparison][comparison]**',
      '>',
      `> **Updated ${date} (UTC)**\\`,
      `> ${includedModelCount} of ${result.ids.length} models included in comparison.`,
      '>',
      `> [![Open the live comparison: Copilot model intelligence vs. cost per task](${chartImagePath})][comparison]`,
      '>',
      '> Bookmark the live link. Its URL stays the same as the catalog changes.',
    ].join('\n'),
    'The bookmark selects **Medium** and **Xhigh** for each model.',
    result.omitted.length && `**Available in Copilot but omitted from the bookmark:** ${modelList(result.omitted)}.`,
    [
      '<details>',
      '<summary>URL details</summary>',
      '',
      '**Proxy URL (stable bookmark):**',
      '',
      '```text',
      bookmarkUrl,
      '```',
      '',
      '**Destination URL (this revision):**',
      '',
      '```text',
      url,
      '```',
      '',
      '</details>',
    ].join('\n'),
    `[comparison]: ${bookmarkUrl}`,
    end,
  ].filter(Boolean).join('\n\n');
  return {
    'README.md': readme.replace(section, () => content),
    'data/models.json': JSON.stringify(result.ids, null, 2) + '\n',
    'index.html': redirect('Compare Copilot models', url),
  };
}
