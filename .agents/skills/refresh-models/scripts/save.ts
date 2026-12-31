import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { baseEffort, chartImagePath, render, type Benchmark, type compare } from './comparisons.ts';

type Comparison = {
  result: ReturnType<typeof compare>;
  points: Benchmark[];
  optionsById: Map<string, string>;
  image: Buffer;
  catalogDate: Date;
};

function benchmarks({ result, points, optionsById }: Comparison) {
  const plotted = new Map(points.map(point => [point.slug, point]));
  // Bookmark order is stable even when the chart draws points in a different order.
  const settings = result.bookmark.map(slug => {
    const effort = baseEffort(optionsById.get(slug) ?? '');
    if (effort !== 'medium' && effort !== 'xhigh') throw new Error(`Unexpected effort for ${slug}.`);
    const point = plotted.get(slug);
    return point ? { slug, effort, score: point.score, cost: point.cost } : { slug, effort };
  });
  return JSON.stringify(settings, null, 2) + '\n';
}

export function saveComparison(directory: string, comparison: Comparison) {
  const path = (name: string) => join(directory, name);
  const matches = (name: string, content: string) =>
    existsSync(path(name)) && readFileSync(path(name), 'utf8') === content;
  const homepage = readFileSync(path('index.html'), 'utf8');
  const files = render(homepage, comparison.result, comparison.catalogDate);
  const snapshot = benchmarks(comparison);
  const snapshotPath = 'data/benchmarks.json';

  const withoutDate = (content: string) =>
    content.replace(/<time datetime="[^"]+">Updated [^<]+<\/time>/g, '');
  if (matches(snapshotPath, snapshot) && matches('data/models.json', files['data/models.json']) &&
      withoutDate(homepage) === withoutDate(files['index.html']) &&
      matches('ingka/index.html', files['ingka/index.html']) && existsSync(path(chartImagePath))) {
    return false;
  }

  // Invalidate the baseline so interrupted catalog-only updates are retried too.
  writeFileSync(path(snapshotPath), '');
  for (const [name, content] of Object.entries(files)) writeFileSync(path(name), content);
  writeFileSync(path(chartImagePath), comparison.image);
  // Save the baseline last so a retry can finish an interrupted update.
  writeFileSync(path(snapshotPath), snapshot);
  return true;
}
