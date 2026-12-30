import assert from 'node:assert/strict';
import test from 'node:test';
import { chartUrl, compare, render } from '../.agents/skills/refresh-models/scripts/comparisons.ts';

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
  assert.throws(() => render('handwritten', compare(catalog, options)), /Missing comparison section/);
});

test('both redirects match the README and repeated generation preserves the surrounding text', () => {
  const input = 'Intro\n<!-- comparisons:start -->old<!-- comparisons:end -->\nFooter';
  const result = compare(catalog, options);
  const files = render(input, result);
  const readme = files['README.md'];
  assert.ok(readme.startsWith('Intro\n') && readme.endsWith('\nFooter'));
  assert.deepEqual(render(readme, result), files);
  for (const [path, slugs] of [['index.html', result.defaults], ['all/index.html', result.all]] as const) {
    const url = chartUrl(slugs);
    assert.ok(readme.includes(`](${url})`));
    assert.ok(files[path].includes(`content="0; url=${url}"`));
    assert.ok(files[path].includes(`href="${url}"`));
    assert.equal(new URL(url).searchParams.get('models'), slugs.join(','));
    assert.equal(new URL(url).hash, '#intelligence-index-vs-cost-per-task-chart');
  }
});
