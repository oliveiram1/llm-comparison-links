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
  { slug: 'alpha-1-2', model: 'Alpha 1.2', effort: 'Max', score: 49, cost: 2 },
];

test('selects defaults and expands only shared efforts, independent of catalog order', () => {
  const result = compare([...catalog, { id: 'auto' }, { id: 'beta-2', policy: { state: 'disabled' } }], options);
  assert.deepEqual(result, {
    ids: ['alpha-1.2', 'beta', 'unlisted'],
    defaults: ['alpha-1-2-medium', 'beta'],
    all: ['alpha-1-2', 'alpha-1-2-medium', 'alpha-1-2-non-reasoning', 'beta'],
    unmatched: ['unlisted'],
    fallbacks: ['beta'],
  });
  assert.deepEqual(compare(catalog.toReversed(), options), result);
});

test('excludes unsupported base efforts and accepts models without effort settings', () => {
  const result = compare([
    { id: 'alpha-1.2', supportedReasoningEfforts: ['medium'] },
    { id: 'beta-2' },
  ], options);
  assert.deepEqual(result.all, ['alpha-1-2-medium', 'beta-2']);
});

test('rejects empty results, ambiguous matches and missing README markers', () => {
  assert.throws(() => compare([], options), /No Copilot models/);
  assert.throws(() => compare(catalog, new Map()), /No Copilot models/);
  assert.throws(() => compare([...catalog, { id: 'alpha-1-2' }], options), /same option/);
  assert.throws(() => render('handwritten', compare(catalog, options), points), /Missing comparison section/);
});

test('keeps stable Pages links and regenerates both chart destinations', () => {
  const refs = '\n[defaults]: https://example.com/\n[all]: https://example.com/all/';
  const input = `Intro\n<!-- comparisons:start -->old<!-- comparisons:end -->${refs}`;
  const result = compare(catalog, options);
  const files = render(input, result, points);
  const readme = files['README.md'];
  assert.ok(readme.startsWith('Intro\n') && readme.endsWith(refs));
  assert.deepEqual(render(readme, result, points.toReversed()), files);
  assert.ok(readme.includes(`](${screenshotPath})][defaults]`));
  assert.ok(readme.includes('[Compare model defaults][defaults]'));
  assert.ok(readme.includes('[Explore all 4 settings][all]'));
  assert.ok(readme.includes('3 of 4 selected settings'));
  assert.ok(readme.includes('Alpha 1.2 | Max | 49 | $2.00'));
  assert.ok(!readme.split('<details>')[1].includes('Alpha 1.2 | Max'));
  for (const [path, slugs] of [['index.html', result.defaults], ['all/index.html', result.all]] as const) {
    const url = chartUrl(slugs);
    assert.ok(files[path].includes(`content="0; url=${url}"`));
    assert.ok(files[path].includes(`href="${url}"`));
    assert.equal(new URL(url).searchParams.get('models'), slugs.join(','));
    assert.equal(new URL(url).hash, '#intelligence-index-vs-cost-per-task-chart');
  }
});
