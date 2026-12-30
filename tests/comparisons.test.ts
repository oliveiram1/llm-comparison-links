import assert from 'node:assert/strict';
import test from 'node:test';
import { chartUrl, compare, render, screenshotPath } from '../.agents/skills/refresh-models/scripts/comparisons.ts';

const catalog = [
  { id: 'alpha-1.2', defaultReasoningEffort: 'medium', supportedReasoningEfforts: ['none', 'medium', 'max'] },
  { id: 'beta', defaultReasoningEffort: 'medium', supportedReasoningEfforts: ['medium', 'xhigh'] },
  { id: 'unlisted' },
];
const options = new Map([
  ['alpha-1-2', 'Max, Default Fallback'],
  ['alpha-1-2-medium', 'Medium'],
  ['alpha-1-2-non-reasoning', 'Non-reasoning'],
  ['alpha-1-2-low', 'Low'],
  ['beta', 'Beta (Xhigh)'],
  ['beta-2', 'Beta 2'],
]);
const points = [
  { slug: 'alpha-1-2-medium', model: 'Alpha 1.2', effort: 'Medium', score: 40, cost: 0.5 },
  { slug: 'beta', model: 'Beta', effort: 'Xhigh', score: 42, cost: 1.2 },
  { slug: 'alpha-1-2', model: 'Alpha 1.2', effort: 'Max', score: 49, cost: 1.14 },
];
const catalogDate = new Date('2026-12-29T23:59:59-05:00');

test('bookmarks defaults and highest shared efforts and retains every shared variant for analysis', () => {
  const result = compare([...catalog, { id: 'auto' }, { id: 'beta-2', policy: { state: 'disabled' } }], options);
  assert.deepEqual(result, {
    ids: ['alpha-1.2', 'beta', 'unlisted'],
    bookmark: ['alpha-1-2-medium', 'alpha-1-2', 'beta'],
    all: ['alpha-1-2', 'alpha-1-2-medium', 'alpha-1-2-non-reasoning', 'beta'],
    unmatched: ['unlisted'],
    fallbacks: ['beta'],
    variantsByModel: new Map([
      ['alpha-1.2', ['alpha-1-2', 'alpha-1-2-non-reasoning', 'alpha-1-2-medium']],
      ['beta', ['beta']],
      ['unlisted', []],
    ]),
  });
  assert.deepEqual(compare(catalog.toReversed(), options), result);
});

test('pairs the highest default effort with the lowest shared effort', () => {
  const result = compare([{ ...catalog[0], defaultReasoningEffort: 'max' }], options);
  assert.deepEqual(result.bookmark, ['alpha-1-2', 'alpha-1-2-non-reasoning']);
});

test('excludes unsupported base efforts and accepts models without effort settings', () => {
  const result = compare([
    { id: 'alpha-1.2', supportedReasoningEfforts: ['medium'] },
    { id: 'beta-2' },
  ], options);
  assert.deepEqual(result.all, ['alpha-1-2-medium', 'beta-2']);
  assert.deepEqual(result.bookmark, result.all);
});

test('rejects empty results, ambiguous matches and missing README markers', () => {
  assert.throws(() => compare([], options), /No Copilot models/);
  assert.throws(() => compare(catalog, new Map()), /No Copilot models/);
  assert.throws(() => compare([...catalog, { id: 'alpha-1-2' }], options), /same option/);
  assert.throws(() => render('handwritten', compare(catalog, options), points, catalogDate), /Missing comparison section/);
});

test('generates one bookmark and forwards the old all-efforts path to it', () => {
  const refs = '\n[comparison]: https://example.com/project/';
  const input = `Intro\n<!-- comparisons:start -->old<!-- comparisons:end -->${refs}`;
  const result = compare(catalog, options);
  const files = render(input, result, points, catalogDate);
  const readme = files['README.md'];
  assert.ok(readme.startsWith('Intro\n') && readme.endsWith(refs));
  assert.deepEqual(render(readme, result, points.toReversed(), catalogDate), files);
  assert.ok(readme.includes(`](${screenshotPath})][comparison]`));
  assert.ok(readme.includes('## 🔖 [Compare Copilot models][comparison]'));
  assert.ok(readme.includes('**3 of 3 selected settings**'));
  assert.ok(readme.includes('**Only one shared setting:** `beta`.'));
  assert.ok(readme.includes('**Ingka / IKEA catalog as of December 30, 2026 (UTC):** 3 models available'));
  assert.ok(readme.includes('**Excluded from the comparison (no match):** `unlisted`.'));
  assert.ok(readme.includes('| Model | Recommendation | Suggested task |'));
  assert.ok(readme.includes('| **Alpha 1.2** | **Highly recommend** | Medium complexity |'));
  assert.ok(readme.includes('| **Beta** | **Recommend** | Medium complexity |'));
  assert.ok(readme.includes('| `unlisted` | **Not rated** | N/A |'));
  const url = chartUrl(result.bookmark);
  assert.ok(files['index.html'].includes(`content="0; url=${url}"`));
  assert.ok(files['index.html'].includes(`href="${url}"`));
  assert.equal(new URL(url).searchParams.get('models'), result.bookmark.join(','));
  assert.equal(new URL(url).hash, '#intelligence-index-vs-cost-per-task-chart');
  assert.ok(files['all/index.html'].includes('content="0; url=../"'));
  assert.ok(files['all/index.html'].includes('href="../"'));
});
