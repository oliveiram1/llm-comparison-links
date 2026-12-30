export type Benchmark = {
  slug: string;
  model: string;
  effort: string;
  score: number;
  cost: number;
};

const ratings = ['Highly recommend', 'Recommend', 'Avoid', 'Not rated'] as const;
const minimumScorePercent = 85;
const mediumComplexityScore = 40;
const highComplexityScore = 50;
const xhighComplexityScore = 55;

export function recommend(variantsByModel: ReadonlyMap<string, string[]>, points: Benchmark[]) {
  const byCost = points.toSorted((a, b) => a.cost - b.cost || b.score - a.score || a.slug.localeCompare(b.slug, 'en'));
  let bestAtPrice: Benchmark | undefined;
  const assessed = byCost.map(point => {
    if (!bestAtPrice || point.score > bestAtPrice.score) bestAtPrice = point;
    const unbeaten = point.score === bestAtPrice.score && point.cost === bestAtPrice.cost;
    const competitive = point.score * 100 >= bestAtPrice.score * minimumScorePercent;
    const halfPriceAlternative = point.cost > 0 && byCost.some(peer =>
      peer.cost <= point.cost / 2 && peer.score >= point.score);
    return { point, rank: unbeaten ? 0 : competitive && !halfPriceAlternative ? 1 : 2 };
  });

  return Array.from(variantsByModel, ([id, slugs]) => {
    const candidates = assessed.filter(({ point }) => slugs.includes(point.slug));
    if (!candidates.length) return { id, rating: 'Not rated' as const, point: undefined };

    const bestRank = Math.min(...candidates.map(({ rank }) => rank));
    const betterEfforts = candidates.filter(({ rank }) => rank === bestRank);
    const topScore = Math.max(...betterEfforts.map(({ point }) => point.score));
    const [pick] = betterEfforts.filter(({ point }) => point.score * 100 >= topScore * minimumScorePercent);
    return { id, rating: ratings[bestRank], point: pick.point };
  });
}

function usd(cost: number) {
  return cost.toLocaleString('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 4 });
}

function cells({ model, effort, score, cost }: Benchmark) {
  return `${model} | ${effort} | ${score} | ${usd(cost)}`;
}

function suggestedTask(score: number) {
  if (score >= xhighComplexityScore) return 'Xhigh complexity';
  if (score >= highComplexityScore) return 'High complexity';
  if (score >= mediumComplexityScore) return 'Medium complexity';
  return 'Low complexity';
}

export function recommendationTable(variantsByModel: ReadonlyMap<string, string[]>, points: Benchmark[]) {
  const rows = recommend(variantsByModel, points).toSorted((a, b) =>
    ratings.indexOf(a.rating) - ratings.indexOf(b.rating) || a.id.localeCompare(b.id, 'en'));
  const table = [
    '| Model | Recommendation | Suggested task |',
    '| :--- | :--- | :--- |',
    ...rows.map(({ id, rating, point }) => point
      ? `| **${point.model}** | **${rating}** | ${suggestedTask(point.score)} |`
      : `| \`${id}\` | **${rating}** | N/A |`),
  ].join('\n');
  const guide = [
    '<details>\n<summary>How to read the recommendations</summary>',
    [
      '**Highly recommend:** No other setting scores higher at the same or lower cost, or matches its score for less.',
      `**Recommend:** Reaches at least ${minimumScorePercent}% of the best score at the same or lower cost, and no setting matches or beats its score for half the price or less.`,
      '**Avoid:** No measured effort meets either recommendation standard.',
      '**Not rated:** None of the matched efforts has both a score and a cost on the chart.',
    ].map(line => `- ${line}`).join('\n'),
    `For each model, the suggestion uses the cheapest effort in its best rating that scores at least ${minimumScorePercent}% of the model's highest score at that rating.`,
    `**Suggested task** is a rough guide based on the Index: **Low complexity** for routine edits (below ${mediumComplexityScore}), **Medium complexity** for everyday coding (${mediumComplexityScore} to under ${highComplexityScore}), **High complexity** for complex work (${highComplexityScore} to under ${xhighComplexityScore}), and **Xhigh complexity** for the most demanding work (${xhighComplexityScore} or higher).`,
    '</details>',
  ].join('\n\n');
  return ['Recommendations compare benchmark score and cost. Suggested tasks range from routine edits to complex work.', table, guide].join('\n\n');
}

export function benchmarkTable(points: Benchmark[]) {
  return [
    '| Model | Effort | Index | Cost/task |',
    '| :--- | :--- | ---: | ---: |',
    ...points.toSorted((a, b) => a.cost - b.cost || b.score - a.score).map(point => `| ${cells(point)} |`),
  ].join('\n');
}
