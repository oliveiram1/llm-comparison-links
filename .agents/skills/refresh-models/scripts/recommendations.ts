export type Benchmark = {
  slug: string;
  model: string;
  effort: string;
  score: number;
  cost: number;
};

// These are suggested spending limits per benchmark task, not Copilot quotas.
const budgets = [
  ['Extraction and classification', 0.06],
  ['Documentation and routine edits', 0.20],
  ['Everyday coding', 0.50],
  ['General development', 0.75],
  ['Complex implementation', 1.25],
  ['Architecture and debugging', 2.50],
  ['Difficult investigations', 3.50],
  ['Highest available score', Infinity],
] as const;

export function recommend(points: Benchmark[]) {
  if (!points.length) throw new Error('No plotted settings to recommend.');
  const ranked = points.toSorted((a, b) => b.score - a.score || a.cost - b.cost || a.slug.localeCompare(b.slug, 'en'));
  return budgets.map(([task, limit]) => ({ task, limit, pick: ranked.find(point => point.cost <= limit) }));
}

function usd(cost: number) {
  return cost.toLocaleString('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 4 });
}

function cells({ model, effort, score, cost }: Benchmark) {
  return `${model} | ${effort} | ${score} | ${usd(cost)}`;
}

export function recommendationTable(points: Benchmark[]) {
  return [
    '| Task | Budget | Model | Effort | Index | Cost/task |',
    '| :--- | ---: | :--- | :--- | ---: | ---: |',
    ...recommend(points).map(({ task, limit, pick }) =>
      `| ${task} | ${Number.isFinite(limit) ? usd(limit) : 'No limit'} | ${pick ? cells(pick) : 'No match | N/A | N/A | N/A'} |`),
  ].join('\n');
}

export function defaultTable(points: Benchmark[]) {
  return [
    '| Model | Effort | Index | Cost/task |',
    '| :--- | :--- | ---: | ---: |',
    ...points.toSorted((a, b) => a.cost - b.cost || b.score - a.score).map(point => `| ${cells(point)} |`),
  ].join('\n');
}
