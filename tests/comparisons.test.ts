import assert from 'node:assert/strict';
import test from 'node:test';
import { chartUrl, compare, render } from '../.agents/skills/refresh-models/scripts/comparisons.ts';

const catalog = [
  { id: 'alpha-1.2', defaultReasoningEffort: 'max', supportedReasoningEfforts: ['none', 'medium', 'max'] },
  { id: 'beta', defaultReasoningEffort: 'xhigh', supportedReasoningEfforts: ['medium', 'xhigh'] },
  { id: 'gamma', supportedReasoningEfforts: ['high'] },
  { id: 'unlisted' },
];
const options = new Map([
  ['alpha-1-2', 'Max, Default Fallback'],
  ['alpha-1-2-medium', 'Medium'],
  ['alpha-1-2-non-reasoning', 'Non-reasoning'],
  ['alpha-1-2-low', 'Low'],
  ['beta', 'Beta (Xhigh)'],
  ['beta-medium', 'Beta (Medium)'],
  ['beta-2', 'Beta 2'],
  ['gamma', 'Gamma (High)'],
]);
const catalogDate = new Date('2026-12-29T23:59:59-05:00');

test('bookmarks only shared Medium and Xhigh settings', () => {
  const result = compare([...catalog, { id: 'auto' }, { id: 'beta-2', policy: { state: 'disabled' } }], options);
  assert.deepEqual(result, {
    ids: ['alpha-1.2', 'beta', 'gamma', 'unlisted'],
    bookmark: ['alpha-1-2-medium', 'beta-medium', 'beta'],
    matchedModelCount: 3,
    omitted: ['gamma', 'unlisted'],
  });
  assert.deepEqual(compare(catalog.toReversed(), options), result);
});

test('selects the suffixed Xhigh setting when the base option is Max', () => {
  const model = { ...catalog[0], supportedReasoningEfforts: ['max', 'xhigh'] };
  const result = compare([model], new Map([...options, ['alpha-1-2-xhigh', 'Xhigh']]));
  assert.deepEqual(result.bookmark, ['alpha-1-2-xhigh']);
});

test('excludes unsupported base efforts and accepts models without effort settings', () => {
  const result = compare([
    { id: 'alpha-1.2', supportedReasoningEfforts: ['medium'] },
    { id: 'beta-2' },
    { id: 'gamma', supportedReasoningEfforts: ['medium'] },
  ], options);
  assert.deepEqual(result.bookmark, ['alpha-1-2-medium']);
  assert.deepEqual(result.omitted, ['beta-2', 'gamma']);
  assert.equal(result.matchedModelCount, 2);
});

test('rejects empty results, ambiguous matches and missing README markers', () => {
  assert.throws(() => compare([], options), /No Copilot models/);
  assert.throws(() => compare(catalog, new Map()), /No Copilot models/);
  assert.throws(() => compare([{ id: 'gamma', supportedReasoningEfforts: ['high'] }], options), /No Copilot models have a shared Medium or Xhigh setting/);
  assert.throws(() => compare([...catalog, { id: 'alpha-1-2' }], options), /same option/);
  assert.throws(() => render('handwritten', compare(catalog, options), catalogDate), /Missing comparison section/);
});

test('generates a dated bookmark card and one redirect', () => {
  const refs = '\n[guide]: https://example.com/project/';
  const input = `Intro\n<!-- comparisons:start -->\n<details><summary>View the chart and scores</summary></details>\n<!-- comparisons:end -->${refs}`;
  const result = compare(catalog, options);
  const files = render(input, result, catalogDate);
  const readme = files['README.md'];
  assert.ok(readme.startsWith('Intro\n') && readme.endsWith(refs));
  assert.deepEqual(render(readme, result, catalogDate), files);
  assert.ok(readme.includes('## Model Comparison Link'));
  const [card] = readme.match(/^> \[!TIP\](?:\n>.*)+/m) ?? [];
  assert.ok(card?.includes('**[Open the live comparison][comparison]**'));
  assert.ok(card.includes('> **Updated December 30, 2026 (UTC)**'));
  assert.ok(card.includes('> 2 of 4 models included in comparison.'));
  assert.match(card, /^> \[!\[[^\]]+\]\(data\/comparison\.png\)\]\[comparison\]$/m);
  assert.ok(readme.includes('**Available in Copilot but omitted from the bookmark:** `gamma`, `unlisted`.'));
  assert.doesNotMatch(readme, /View the chart and scores|Cost\/task|`alpha-1\.2`/i);
  const url = chartUrl(result.bookmark);
  const [, details] = readme.match(/<details>\n<summary>URL details<\/summary>([\s\S]*?)<\/details>/) ?? [];
  const bookmarkUrl = readme.match(/^\[comparison\]: (\S+)$/m)?.[1];
  assert.ok(bookmarkUrl);
  assert.ok(details?.includes(`**Proxy URL (stable bookmark):**\n\n\`\`\`text\n${bookmarkUrl}\n\`\`\``));
  assert.ok(details.includes(`\n${url}\n`));
  assert.ok(files['index.html'].includes(`content="0; url=${url}"`));
  assert.ok(files['index.html'].includes(`href="${url}"`));
  assert.equal(new URL(url).searchParams.get('models'), 'alpha-1-2-medium,beta-medium,beta');
  assert.equal(new URL(url).hash, '#intelligence-index-vs-cost-per-task-chart');
  assert.deepEqual(Object.keys(files).toSorted(), ['README.md', 'data/models.json', 'index.html']);
});
