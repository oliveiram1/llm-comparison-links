import type { Model } from '@microsoft/copilot-sdk';

export const chart = 'intelligence-index-vs-cost-per-task-chart';
export const site = 'https://artificialanalysis.ai/models';

type CatalogEntry = Pick<Model, 'id' | 'policy' | 'supportedReasoningEfforts' | 'defaultReasoningEffort'>;

// The unsuffixed option can mean Max on one model and Xhigh on another.
function baseEffort(label: string) {
  const effort = label.match(/(?:^|\()(non-reasoning|minimal|low|medium|high|xhigh|max)\b/i)?.[1].toLowerCase();
  return effort === 'non-reasoning' ? 'none' : effort;
}

export function compare(catalog: CatalogEntry[], options: Map<string, string>) {
  const models = catalog
    .filter(model => model.id !== 'auto' && model.policy?.state !== 'disabled')
    .sort((a, b) => a.id.localeCompare(b.id, 'en'));
  const defaults: string[] = [];
  const all: string[] = [];
  const unmatched: string[] = [];
  const fallbacks: string[] = [];

  for (const model of models) {
    const { id, supportedReasoningEfforts: efforts = [], defaultReasoningEffort } = model;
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

    const preferred = variants.get(defaultReasoningEffort);
    const selected = preferred ?? variants.values().next().value;
    if (!selected) {
      unmatched.push(id);
      continue;
    }
    if (defaultReasoningEffort && !preferred) fallbacks.push(id);
    defaults.push(selected);
    all.push(...variants.values());
  }

  if (!defaults.length) throw new Error('No Copilot models matched the Artificial Analysis picker.');
  if (new Set(all).size !== all.length) throw new Error('Multiple Copilot entries matched the same option.');
  return { ids: models.map(model => model.id), defaults, all: all.sort(), unmatched, fallbacks };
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
  <title>${title} | IKEA Copilot models</title>
</head>
<body>
  <a href="${url}">${title} on Artificial Analysis</a>
</body>
</html>
`;
}

export function summary(result: ReturnType<typeof compare>) {
  const { ids, defaults, all, unmatched, fallbacks } = result;
  return [
    `${defaults.length} of ${ids.length} Copilot models matched.`,
    unmatched.length && `Missing from the comparison: ${unmatched.join(', ')}.`,
    fallbacks.length && `Default effort unavailable, using another setting: ${fallbacks.join(', ')}.`,
  ].filter(Boolean).join('\n\n');
}

export function render(readme: string, result: ReturnType<typeof compare>) {
  const start = '<!-- comparisons:start -->';
  const end = '<!-- comparisons:end -->';
  const section = /<!-- comparisons:start -->[\s\S]*?<!-- comparisons:end -->/;
  if (!section.test(readme)) throw new Error('Missing comparison section in README.md');
  const defaults = chartUrl(result.defaults);
  const all = chartUrl(result.all);
  const links = `**[Compare one setting per model](${defaults})** · [Compare all ${result.all.length} settings](${all})`;
  return {
    'README.md': readme.replace(section, `${start}\n${links}\n\n${summary(result)}\n${end}`),
    'data/models.json': JSON.stringify(result.ids, null, 2) + '\n',
    'index.html': redirect('Compare one setting per model', defaults),
    'all/index.html': redirect('Compare all reasoning efforts', all),
  };
}
