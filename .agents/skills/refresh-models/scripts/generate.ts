import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { CopilotClient } from '@microsoft/copilot-sdk';
import { chromium } from 'playwright-core';
import { openComparison, readPoints } from './chart.ts';
import { chart, compare, render, screenshotPath, site, summary } from './comparisons.ts';

async function copilotModels() {
  const client = new CopilotClient({ mode: 'coding-agent' });
  try {
    await client.start();
    if (!(await client.getAuthStatus()).isAuthenticated) throw new Error('Sign in with copilot login.');
    return (await client.rpc.models.list({})).models;
  } finally {
    await client.stop();
  }
}

async function refresh() {
  const models = await copilotModels();
  const catalogDate = new Date();
  const browser = await chromium.launch({ channel: 'chrome' });
  try {
    const page = await browser.newPage();
    await page.goto(`${site}#${chart}`, { waitUntil: 'domcontentloaded' });
    const root = page.locator(`#${chart}`);
    await root.locator('circle[data-chart-item-id]').first().waitFor();
    await root.getByRole('combobox').click();
    const options = page.getByRole('option');
    await options.first().waitFor();
    const entries = await options.evaluateAll(items =>
      items.map(item => [item.getAttribute('data-value') ?? '', item.textContent.trim()] as const)
    );
    await page.close();
    const optionsById = new Map(entries);
    const result = compare(models, optionsById);

    const defaults = await openComparison(await browser.newPage({
      viewport: { width: 1280, height: 1050 }, deviceScaleFactor: 2, colorScheme: 'light',
    }), result.defaults);
    const screenshot = await defaults.locator('.recharts-wrapper').screenshot({ animations: 'disabled' });
    const defaultPoints = await readPoints(defaults, result.defaults, optionsById);
    const all = await openComparison(await browser.newPage({ viewport: { width: 1680, height: 1140 } }), result.all);
    const points = await readPoints(all, result.all, optionsById);
    const shared = points.filter(point => result.defaults.includes(point.slug));
    if (shared.length !== defaultPoints.length || shared.some(point => !defaultPoints.some(other =>
      point.slug === other.slug && point.score === other.score && point.cost === other.cost))) {
      throw new Error('Default and full charts disagree.');
    }
    return { result, screenshot, points, catalogDate };
  } finally {
    await browser.close();
  }
}

const { result, screenshot, points, catalogDate } = await refresh();
const files = render(readFileSync('README.md', 'utf8'), result, points, catalogDate);
mkdirSync('all', { recursive: true });
for (const [path, content] of Object.entries(files)) writeFileSync(path, content);
writeFileSync(screenshotPath, screenshot);
console.log(summary(result));
