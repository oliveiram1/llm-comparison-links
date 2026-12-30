import { readFileSync, writeFileSync } from 'node:fs';
import { CopilotClient } from '@microsoft/copilot-sdk';
import { chromium } from 'playwright-core';
import { openComparison, readPoints } from './chart.ts';
import { chart, chartImagePath, compare, render, site, summary } from './comparisons.ts';

const pngSignature = '89504e470d0a1a0a';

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

    const bookmark = await openComparison(await browser.newPage({
      viewport: { width: 1280, height: 1050 }, deviceScaleFactor: 2, colorScheme: 'light',
    }), result.bookmark);
    const [download] = await Promise.all([
      bookmark.page().waitForEvent('download', { timeout: 30_000 }),
      bookmark.getByRole('button', { name: 'Download chart as image', exact: true }).click({ timeout: 30_000 }),
    ]);
    const image = readFileSync(await download.path());
    if (image.subarray(0, 8).toString('hex') !== pngSignature) throw new Error('Chart download is not a PNG image.');
    const points = await readPoints(bookmark, result.bookmark, optionsById);
    return { result, image, points, catalogDate };
  } finally {
    await browser.close();
  }
}

const { result, image, points, catalogDate } = await refresh();
const files = render(readFileSync('README.md', 'utf8'), result, points, catalogDate);
for (const [path, content] of Object.entries(files)) writeFileSync(path, content);
writeFileSync(chartImagePath, image);
console.log(summary(result));
