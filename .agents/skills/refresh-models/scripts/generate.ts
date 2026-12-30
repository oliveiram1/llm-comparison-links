import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { CopilotClient } from '@microsoft/copilot-sdk';
import { chromium, type Page } from 'playwright-core';
import { chart, chartUrl, compare, render, site, summary } from './comparisons.ts';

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

async function openChart(page: Page, url: string) {
  await page.goto(url, { waitUntil: 'domcontentloaded' });
  return page.locator(`#${chart}`).getByRole('combobox');
}

async function refresh() {
  const models = await copilotModels();
  const browser = await chromium.launch({ channel: 'chrome' });
  try {
    const page = await browser.newPage();
    const modelPicker = await openChart(page, site);
    await modelPicker.click();
    const options = page.getByRole('option');
    await options.first().waitFor();
    const entries = await options.evaluateAll(items =>
      items.map(item => [item.getAttribute('data-value') ?? '', item.textContent.trim()] as const)
    );
    const result = compare(models, new Map(entries));

    // An unknown slug still gets HTTP 200. Check the count in a fresh chart for each URL.
    for (const slugs of [result.defaults, result.all]) {
      const check = await browser.newPage();
      const picker = await openChart(check, chartUrl(slugs));
      await picker.filter({ hasText: new RegExp(`^${slugs.length} of [\\d,]+ models?$`) }).waitFor();
      console.log(`Verified ${slugs.length} chart selections.`);
      await check.close();
    }
    return result;
  } finally {
    await browser.close();
  }
}

const result = await refresh();
const files = render(readFileSync('README.md', 'utf8'), result);
mkdirSync('all', { recursive: true });
for (const [path, content] of Object.entries(files)) writeFileSync(path, content);
console.log(summary(result));
