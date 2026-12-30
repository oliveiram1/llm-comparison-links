import assert from 'node:assert/strict';
import test from 'node:test';
import { parseTooltip } from '../.agents/skills/refresh-models/scripts/chart.ts';
import { recommend, recommendationTable } from '../.agents/skills/refresh-models/scripts/recommendations.ts';

const options = new Map([['alpha-1-2', 'Max, Default Fallback'], ['alpha-1-2-medium', 'Alpha 1.2 (Medium)']]);
const selected = [...options.keys()];

function tooltip(name: string, price: string, score: string) {
  return `${name}\nCost per Task (USD, Log Scale)\n${price}\nArtificial Analysis Intelligence Index\n${score}\nClick for more info`;
}

test('reads the exact effort and cost from selected chart points', () => {
  const point = parseTooltip(tooltip('Alpha 1.2 (medium)', '$0.0524', '16'), selected, options);
  assert.deepEqual(point, { slug: 'alpha-1-2-medium', model: 'Alpha 1.2', effort: 'Medium', cost: 0.0524, score: 16 });
  assert.match(recommendationTable(new Map([['alpha-1.2', selected]]), [point]), /\| Low complexity \|/);
  assert.equal(parseTooltip(tooltip('Alpha 1.2 (max)', '$1.20', '54'), selected, options).slug, 'alpha-1-2');
});

test('rejects unselected models, unsupported efforts and missing metrics', () => {
  for (const text of [
    tooltip('Reference (medium)', '$0.01', '90'),
    tooltip('Alpha 1.2 (high)', '$0.10', '40'),
    tooltip('Alpha 1.2 (max)', 'N/A', '49'),
    tooltip('Alpha 1.2 (max)', '$1.20', ''),
  ]) assert.throws(() => parseTooltip(text, selected, options));
});

test('applies the half-price rule when both settings are free', () => {
  const best = { slug: 'alpha', model: 'Alpha', effort: 'Max', cost: 0, score: 100 };
  const tied = { ...best, slug: 'beta', model: 'Beta' };
  const weaker = { ...best, slug: 'gamma', model: 'Gamma', score: 90 };
  const models = new Map([['alpha', ['alpha']], ['beta', ['beta']], ['gamma', ['gamma']]]);

  assert.deepEqual(recommend(models, [weaker, tied, best]).map(({ rating }) => rating), [
    'Highly recommend', 'Highly recommend', 'Avoid',
  ]);
});

test('rates each model once and selects an effort at its strongest rating', () => {
  const alphaLow = { slug: 'alpha-low', model: 'Alpha', effort: 'Low', cost: 0.20, score: 25 };
  const alphaMedium = { ...alphaLow, slug: 'alpha-medium', effort: 'Medium', cost: 0.47, score: 48 };
  const alphaMax = { ...alphaLow, slug: 'alpha', effort: 'Max', cost: 1.14, score: 54 };
  const beta = { slug: 'beta', model: 'Beta', effort: 'Max', cost: 1.20, score: 54 };
  const gamma = { slug: 'gamma', model: 'Gamma', effort: 'Max', cost: 1.14, score: 45 };
  const epsilon = { slug: 'epsilon', model: 'Epsilon', effort: 'High', cost: 2.28, score: 54 };
  const points = [beta, gamma, epsilon, alphaMedium, alphaMax, alphaLow];
  const models = new Map([
    ['alpha', ['alpha-low', 'alpha-medium', 'alpha']],
    ['beta', ['beta']],
    ['gamma', ['gamma']],
    ['epsilon', ['epsilon']],
    ['delta', ['delta']],
    ['unmatched', []],
  ]);
  const rows = recommend(models, points);
  assert.deepEqual(rows, [
    { id: 'alpha', rating: 'Highly recommend', point: alphaMedium },
    { id: 'beta', rating: 'Recommend', point: beta },
    { id: 'gamma', rating: 'Avoid', point: gamma },
    { id: 'epsilon', rating: 'Avoid', point: epsilon },
    { id: 'delta', rating: 'Not rated', point: undefined },
    { id: 'unmatched', rating: 'Not rated', point: undefined },
  ]);
  assert.deepEqual(recommend(models, points.toReversed()), rows);
  const extraComplex = { slug: 'zeta', model: 'Zeta', effort: 'High', cost: 2, score: 55 };
  const table = recommendationTable(new Map([...models, ['zeta', ['zeta']]]), [...points, extraComplex]);
  assert.match(table, /\*\*Beta\*\* \| \*\*Recommend\*\* \| High complexity/);
  assert.match(table, /\*\*Zeta\*\* \| \*\*Highly recommend\*\* \| Xhigh complexity/);
  assert.ok(table.indexOf('**Alpha**') < table.indexOf('**Zeta**'));
  assert.ok(table.indexOf('**Zeta**') < table.indexOf('**Beta**'));
});
