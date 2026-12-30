import assert from 'node:assert/strict';
import test from 'node:test';
import { chartUrl, compare, render, screenshotPath } from '../.agents/skills/refresh-models/scripts/comparisons.ts';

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
const points = [
  { slug: 'alpha-1-2-medium', model: 'Alpha 1.2', effort: 'Medium', score: 40, cost: 0.5 },
  { slug: 'beta', model: 'Beta', effort: 'Xhigh', score: 42, cost: 1.2 },
  { slug: 'alpha-1-2', model: 'Alpha 1.2', effort: 'Max', score: 49, cost: 1.14 },
  { slug: 'gamma', model: 'Gamma', effort: 'High', score: 20, cost: 3 },
];
const catalogDate = new Date('2026-12-29T23:59:59-05:00');

test('bookmarks only Medium and Xhigh and keeps every shared variant for recommendations', () => {
  const result = compare([...catalog, { id: 'auto' }, { id: 'beta-2', policy: { state: 'disabled' } }], options);
  assert.deepEqual(result, {
    ids: ['alpha-1.2', 'beta', 'gamma', 'unlisted'],
    bookmark: ['alpha-1-2-medium', 'beta-medium', 'beta'],
    all: ['alpha-1-2', 'alpha-1-2-medium', 'alpha-1-2-non-reasoning', 'beta', 'beta-medium', 'gamma'],
    unmatched: ['unlisted'],
    singleBookmarkEffort: ['alpha-1.2'],
    otherEffortsOnly: ['gamma'],
    variantsByModel: new Map([
      ['alpha-1.2', ['alpha-1-2', 'alpha-1-2-non-reasoning', 'alpha-1-2-medium']],
      ['beta', ['beta', 'beta-medium']],
      ['gamma', ['gamma']],
      ['unlisted', []],
    ]),
  });
  assert.deepEqual(compare(catalog.toReversed(), options), result);
});

test('selects the suffixed Xhigh setting when the base option is Max', () => {
  const model = { ...catalog[0], supportedReasoningEfforts: ['max', 'xhigh'] };
  const result = compare([model], new Map([...options, ['alpha-1-2-xhigh', 'Xhigh']]));
  assert.deepEqual(result.bookmark, ['alpha-1-2-xhigh']);
  assert.deepEqual(result.all, ['alpha-1-2', 'alpha-1-2-xhigh']);
});

test('excludes unsupported base efforts and accepts models without effort settings', () => {
  const result = compare([
    { id: 'alpha-1.2', supportedReasoningEfforts: ['medium'] },
    { id: 'beta-2' },
  ], options);
  assert.deepEqual(result.all, ['alpha-1-2-medium', 'beta-2']);
  assert.deepEqual(result.bookmark, ['alpha-1-2-medium']);
  assert.deepEqual(result.otherEffortsOnly, ['beta-2']);
});

test('rejects empty results, ambiguous matches and missing README markers', () => {
  assert.throws(() => compare([], options), /No Copilot models/);
  assert.throws(() => compare(catalog, new Map()), /No Copilot models/);
  assert.throws(() => compare([{ id: 'gamma', supportedReasoningEfforts: ['high'] }], options), /No Copilot models have a shared Medium or Xhigh setting/);
  assert.throws(() => compare([...catalog, { id: 'alpha-1-2' }], options), /same option/);
  assert.throws(() => render('handwritten', compare(catalog, options), points, catalogDate), /Missing comparison section/);
});

test('generates only one bookmark redirect', () => {
  const refs = '\n[comparison]: https://example.com/project/';
  const input = `Intro\n<!-- comparisons:start -->old<!-- comparisons:end -->${refs}`;
  const result = compare(catalog, options);
  const files = render(input, result, points, catalogDate);
  const readme = files['README.md'];
  assert.ok(readme.startsWith('Intro\n') && readme.endsWith(refs));
  assert.deepEqual(render(readme, result, points.toReversed(), catalogDate), files);
  assert.ok(readme.includes(`](${screenshotPath})][comparison]`));
  assert.ok(readme.includes('## 🔖 [Compare Copilot models][comparison]'));
  assert.ok(readme.includes('**2 of 3 selected settings**'));
  assert.ok(readme.includes('**Only one bookmark setting:** `alpha-1.2`.'));
  assert.ok(readme.includes('**Other efforts only (omitted from bookmark):** `gamma`.'));
  assert.ok(readme.includes('**Ingka / IKEA catalog as of December 30, 2026 (UTC):** 4 models available'));
  assert.ok(readme.includes('**No match in Artificial Analysis:** `unlisted`.'));
  assert.ok(readme.includes('| Model | Recommendation | Suggested task |'));
  assert.ok(readme.includes('| **Alpha 1.2** | **Highly recommend** | Medium complexity |'));
  assert.ok(readme.includes('| **Beta** | **Recommend** | Medium complexity |'));
  assert.ok(readme.includes('| **Gamma** | **Avoid** | Low complexity |'));
  assert.ok(readme.includes('| `unlisted` | **Not rated** | N/A |'));
  const url = chartUrl(result.bookmark);
  assert.ok(files['index.html'].includes(`content="0; url=${url}"`));
  assert.ok(files['index.html'].includes(`href="${url}"`));
  assert.equal(new URL(url).searchParams.get('models'), 'alpha-1-2-medium,beta-medium,beta');
  assert.equal(new URL(url).hash, '#intelligence-index-vs-cost-per-task-chart');
  assert.deepEqual(Object.keys(files).toSorted(), ['README.md', 'data/models.json', 'index.html']);
});
