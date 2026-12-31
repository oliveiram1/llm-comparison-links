import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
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
const homepage = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const section = '<!-- comparisons:ingka:start -->\nOutdated comparison\n<!-- comparisons:ingka:end -->';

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

test('rejects empty results, ambiguous matches and invalid comparison markers', () => {
  assert.throws(() => compare([], options), /No Copilot models/);
  assert.throws(() => compare(catalog, new Map()), /No Copilot models/);
  assert.throws(() => compare([{ id: 'gamma', supportedReasoningEfforts: ['high'] }], options), /No Copilot models have a shared Medium or Xhigh setting/);
  assert.throws(() => compare([...catalog, { id: 'alpha-1-2' }], options), /same option/);
  const result = compare(catalog, options);
  for (const invalid of ['', section + section, section.replace('Outdated comparison', '<!-- comparisons:another:start -->')]) {
    assert.throws(() => render(invalid, result, catalogDate), /invalid Ingka comparison section in index.html/);
  }
});

test('refreshes the directory and proxy without rewriting the README', () => {
  const result = compare(catalog, options);
  const files = render(homepage, result, catalogDate);
  assert.deepEqual(render(files['index.html'], result, catalogDate), files);
  const url = chartUrl(result.bookmark);
  const bookmarkUrl = 'https://oliveiram1.github.io/llm-comparison-links/ingka/';
  const directory = files['index.html'];
  assert.ok(directory.replaceAll('<wbr>', '').includes(`>${bookmarkUrl}</code>`));
  assert.ok(directory.includes('href="./ingka/"'));
  assert.ok(directory.includes('<span>2 of 4 models</span>'));
  assert.ok(directory.includes('<time datetime="2026-12-30">Updated Dec 30, 2026</time>'));
  assert.ok(directory.includes('Omitted: <code>gamma</code>, <code>unlisted</code>.'));
  assert.ok(directory.includes('src="./data/comparison.png"'));
  assert.ok(files['ingka/index.html'].includes(`content="0; url=${url}"`));
  assert.ok(files['ingka/index.html'].includes(`href="${url}"`));
  assert.equal(new URL(url).searchParams.get('models'), 'alpha-1-2-medium,beta-medium,beta');
  assert.equal(new URL(url).hash, '#intelligence-index-vs-cost-per-task-chart');
  assert.deepEqual(Object.keys(files).toSorted(), ['data/models.json', 'index.html', 'ingka/index.html']);
});

test('removes stale omissions without changing neighboring homepage cards', () => {
  const before = '<article>First</article><article><details>';
  const after = '</details></article><article><!-- comparisons:other:start -->Last<!-- comparisons:other:end --></article>';
  const files = render(before + section + after, compare(catalog.slice(0, 2), options), catalogDate);
  const page = files['index.html'];
  assert.ok(page.startsWith(before) && page.endsWith(after));
  assert.ok(page.includes('<span>2 of 2 models</span>'));
  assert.doesNotMatch(page, /Omitted:|Outdated comparison/);
});
