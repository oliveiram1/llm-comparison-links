import assert from 'node:assert/strict';
import test from 'node:test';
import { parseTooltip } from '../.agents/skills/refresh-models/scripts/chart.ts';

const options = new Map([['alpha-1-2', 'Max, Default Fallback'], ['alpha-1-2-medium', 'Alpha 1.2 (Medium)']]);
const selected = [...options.keys()];

function tooltip(name: string, price: string, score: string) {
  return `${name}\nCost per Task (USD, Log Scale)\n${price}\nArtificial Analysis Intelligence Index\n${score}\nClick for more info`;
}

test('reads the exact effort and cost from selected chart points', () => {
  const point = parseTooltip(tooltip('Alpha 1.2 (medium)', '$0.0524', '16'), selected, options);
  assert.deepEqual(point, { slug: 'alpha-1-2-medium', model: 'Alpha 1.2', effort: 'Medium', cost: 0.0524, score: 16 });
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
