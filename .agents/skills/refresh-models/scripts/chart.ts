import type { Locator, Page } from 'playwright-core';
import { baseEffort, chart, chartUrl } from './comparisons.ts';
import type { Benchmark } from './recommendations.ts';

export function parseTooltip(text: string, selected: string[], options: Map<string, string>): Benchmark {
  const [label, costAxis, price, scoreAxis, value] = text.split('\n');
  const match = label.match(/^([A-Za-z0-9][A-Za-z0-9 ._-]*?)(?: \(([a-z-]+)\))?$/i);
  if (!match || !costAxis?.startsWith('Cost per Task (USD') || !/^\$\d+(\.\d{1,4})?$/.test(price)
      || scoreAxis !== 'Artificial Analysis Intelligence Index' || !/^\d+(\.\d+)?$/.test(value)) {
    throw new Error(`Unexpected benchmark tooltip for ${label}.`);
  }
  const [, model, effort] = match;
  const base = model.toLowerCase().replace(/[ ._]/g, '-');
  const suffix = effort?.toLowerCase();
  const explicit = `${base}-${suffix}`;
  // The picker sometimes uses an unsuffixed ID for Max or Xhigh. Check its label.
  const slug = suffix && selected.includes(explicit) ? explicit : base;
  const option = options.get(slug);
  if (!selected.includes(slug) || !option || baseEffort(option) !== baseEffort(suffix ?? '')) {
    throw new Error(`Unexpected chart selection: ${label}.`);
  }
  const cost = Number(price.slice(1));
  const score = Number(value);
  if (!Number.isFinite(cost) || score > 100) throw new Error(`Invalid benchmark for ${label}.`);
  return { slug, model, effort: suffix ? suffix[0].toUpperCase() + suffix.slice(1) : 'Default', score, cost };
}

export async function openComparison(page: Page, slugs: string[]) {
  await page.goto(chartUrl(slugs), { waitUntil: 'domcontentloaded' });
  const root = page.locator(`#${chart}`);
  // Unknown IDs still return HTTP 200, so check the picker on a fresh page.
  await root.getByRole('combobox').filter({ hasText: new RegExp(`^${slugs.length} of [\\d,]+ models?$`) }).waitFor();
  await root.locator('svg text:not([class])').first().waitFor();
  await root.evaluate(async el => {
    await document.fonts.ready;
    el.scrollIntoView({ block: 'center', behavior: 'instant' });
  });
  console.log(`Verified ${slugs.length} chart selections.`);
  return root;
}

export async function readPoints(root: Locator, slugs: string[], options: Map<string, string>) {
  const page = root.page();
  // Faded reference points are outside the selection. Hover changes opacity, so
  // collect all selected positions before moving the pointer.
  const positions = await root.locator('circle[data-chart-item-id][opacity="1"]').evaluateAll(circles =>
    circles.map(circle => {
      const { x, y, width, height } = circle.getBoundingClientRect();
      return { x: x + width / 2, y: y + height / 2 };
    }));
  const labels = new Set(await root.locator('svg text:not([class])').allTextContents());
  const tooltip = page.locator('div.pointer-events-none.fixed').filter({ hasText: 'Cost per Task' });
  const points: Benchmark[] = [];
  for (const { x, y } of positions) {
    await page.mouse.move(0, 0);
    await tooltip.waitFor({ state: 'hidden', timeout: 3000 });
    await page.mouse.move(x, y);
    const text = await tooltip.innerText({ timeout: 3000 });
    const point = parseTooltip(text, slugs, options);
    if (!labels.delete(text.split('\n')[0]) || points.some(other => other.slug === point.slug)) {
      throw new Error(`Duplicate or unexpected chart point: ${point.slug}.`);
    }
    points.push(point);
  }
  if (!points.length || labels.size) throw new Error('Could not read every plotted selection.');
  console.log(`Read ${points.length} plotted settings.`);
  return points;
}
