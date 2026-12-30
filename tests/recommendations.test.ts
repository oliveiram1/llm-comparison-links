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
  assert.match(recommendationTable([point]), /\$0\.0524/);
  assert.equal(parseTooltip(tooltip('Alpha 1.2 (max)', '$1.20', '54'), selected, options).slug, 'alpha-1-2');
});

test('rejects unselected models, unsupported efforts and missing metrics', () => {
  for (const text of [
    tooltip('Reference (medium)', '$0.01', '90'),
    tooltip('Alpha 1.2 (high)', '$0.10', '40'),
    tooltip('Alpha 1.2 (max)', 'N/A', '49'),
    tooltip('Alpha 1.2 (max)', '$1.20', ''),
  ]) assert.throws(() => parseTooltip(text, selected, options));
  assert.throws(() => recommend([]), /No plotted settings/);
});

test('ranks by score within each budget and breaks displayed ties by lower cost', () => {
  const medium = { slug: 'alpha-1-2-medium', model: 'Alpha 1.2', effort: 'Medium', cost: 0.50, score: 48 };
  const expensive = { ...medium, slug: 'beta', model: 'Beta', cost: 0.70 };
  const max = { ...medium, slug: 'alpha-1-2', effort: 'Max', cost: 0.76, score: 54 };
  const rows = recommend([max, expensive, medium]);
  assert.equal(rows.length, 8);
  assert.equal(rows[0].pick, undefined);
  assert.equal(rows.find(row => row.limit === 0.50)?.pick, medium);
  assert.equal(rows.find(row => row.limit === 0.75)?.pick, medium);
  assert.equal(rows.at(-1)?.pick, max);
  assert.deepEqual(recommend([medium, expensive, max]), rows);
});
