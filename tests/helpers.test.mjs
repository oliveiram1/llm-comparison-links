import assert from "node:assert/strict";
import test from "node:test";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const H = require("../helpers.js");

test("escapeHtml prevents XSS injection", () => {
  assert.equal(H.escapeHtml('<script>alert("x")</script>'), "&lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt;");
});

test("computeBlendedCost uses 3:1 input-to-output ratio", () => {
  assert.equal(H.computeBlendedCost(1.0, 5.0), 2.0);
  assert.equal(H.computeBlendedCost(0.1, 0.5), 0.2);
  assert.equal(H.computeBlendedCost(null, 1.0), null);
});

test("computeFrontierIds finds Pareto-optimal models", () => {
  const items = [
    { id: "cheap-weak", cost: 0.2, score: 20 },
    { id: "dominated", cost: 0.5, score: 18 },
    { id: "mid-strong", cost: 0.5, score: 40 },
    { id: "expensive-best", cost: 2.0, score: 60 },
  ];
  const frontier = H.computeFrontierIds(
    items,
    (x) => x.id,
    (x) => x.cost,
    (x) => x.score
  );
  assert.deepEqual([...frontier].sort(), ["cheap-weak", "expensive-best", "mid-strong"]);
});

test("formatMoney, formatTtl, formatDeltaPct, formatDurationSeconds", () => {
  assert.equal(H.formatMoney(0.005), "$0.0050");
  assert.equal(H.formatMoney(0.05), "$0.050");
  assert.equal(H.formatMoney(2.5), "$2.50");
  assert.equal(H.formatMoney(null), "—");
  assert.equal(H.formatTtl(3665), "1h 1m");
  assert.equal(H.formatTtl(604800 - 3600), "6d 23h");
  assert.equal(H.formatDeltaPct(-25.4), "-25% vs AA");
  assert.equal(H.formatDeltaPct(10.2), "+10% vs AA");
  assert.equal(H.formatDurationSeconds(1.234), "1.23s");
  assert.equal(H.formatDurationSeconds(125), "2m 5s");
});

test("seedModelsFromStatic converts credits to USD and attaches cached prices", () => {
  const seeded = H.seedModelsFromStatic(
    { models: { "Claude Haiku 5.5": { in: 10, out: 50 } } },
    { "Claude Haiku 5.5": { status: "yes", note: "Default" } },
    { rows: [{ copilot: "Claude Haiku 5.5", cached: 0.01 }] }
  );
  assert.equal(seeded.length, 1);
  assert.equal(seeded[0].id, "claude-haiku-5-5");
  assert.equal(seeded[0].input_cost, 0.1);
  assert.equal(seeded[0].cached_cost, 0.01);
  assert.equal(seeded[0].output_cost, 0.5);
  assert.equal(seeded[0].custom_blended_cost, 0.2);
});

test("parseAACachePayload normalizes AA v2 response and evaluates 7d weekly TTL", () => {
  const cache = H.parseAACachePayload(
    {
      tier: "free",
      intelligence_index_version: 5,
      fetched_at_epoch: 1700000000,
      data: [
        {
          slug: "claude-haiku-5-5-high",
          name: "Claude Haiku 5.5 (high)",
          model_creator: { name: "Anthropic" },
          evaluations: {
            artificial_analysis_intelligence_index: 30,
            artificial_analysis_coding_index: 34.5,
            artificial_analysis_agentic_index: 28,
          },
          pricing: { price_1m_input_tokens: 0.25, price_1m_output_tokens: 1.25 },
          performance_v3: {
            mean_output_tokens_per_second: 145.2,
            mean_time_to_first_token_seconds: 0.38,
            time_per_task_seconds: 390,
          },
        },
      ],
    },
    "Static JSON"
  );
  assert.equal(cache.models.length, 1);
  assert.equal(cache.models[0].coding_index, 34.5);
  assert.equal(cache.models[0].price_1m_blended_3_to_1, 0.5);

  const fresh = H.getAACacheStatus(cache, 1700003600);
  assert.equal(fresh.has_cache, true);
  assert.equal(fresh.is_fresh, true);
  assert.equal(fresh.ttl_remaining_seconds, 604800 - 3600);

  const stillFreshWithinWeek = H.getAACacheStatus(cache, 1700090000);
  assert.equal(stillFreshWithinWeek.has_cache, true);
  assert.equal(stillFreshWithinWeek.is_fresh, true);

  const expiredAfterWeek = H.getAACacheStatus(cache, 1700610000);
  assert.equal(expiredAfterWeek.has_cache, true);
  assert.equal(expiredAfterWeek.is_fresh, false);
});

test("computeBaselineDiff and mergeStaticBaseline preserve custom edits while picking up weekly updates", () => {
  const stored = [
    { id: "haiku", name: "Claude Haiku 5.5", provider: "GitHub Copilot", input_cost: 0.1, cached_cost: 0.01, output_cost: 0.5, status: "yes", note: "My custom note", aa_slug: "custom-haiku" },
    { id: "my-local", name: "Local Qwen", provider: "Ollama", input_cost: 0, cached_cost: null, output_cost: 0, status: "try", note: "Local only", aa_slug: null },
  ];
  const baseline = [
    { id: "haiku", name: "Claude Haiku 5.5", provider: "GitHub Copilot", input_cost: 0.15, cached_cost: 0.015, output_cost: 0.6, status: "yes", note: "Default note", aa_slug: null },
    { id: "new-weekly", name: "GPT-6.3 Weekly", provider: "GitHub Copilot", input_cost: 1.0, cached_cost: 0.1, output_cost: 4.0, status: "try", note: "New this week", aa_slug: null },
  ];
  const diff = H.computeBaselineDiff(stored, baseline);
  assert.equal(diff.hasUpdates, true);
  assert.equal(diff.added.length, 1);
  assert.equal(diff.rateChanged.length, 1);

  const merged = H.mergeStaticBaseline(stored, baseline, { updateRates: true });
  assert.equal(merged.length, 3);
  const haiku = merged.find((m) => m.id === "haiku");
  assert.equal(haiku.input_cost, 0.15);
  assert.equal(haiku.note, "My custom note");
  assert.equal(haiku.aa_slug, "custom-haiku");
  assert.ok(merged.some((m) => m.id === "my-local"));
  assert.ok(merged.some((m) => m.id === "new-weekly"));
});

test("parseRateLimitHeaders extracts X-RateLimit-* and Retry-After", () => {
  const rl = H.parseRateLimitHeaders(
    {
      "X-RateLimit-Limit": "100",
      "X-RateLimit-Remaining": "98",
      "X-RateLimit-Reset": "120",
    },
    1700000000
  );
  assert.equal(rl.limit, 100);
  assert.equal(rl.remaining, 98);
  assert.equal(rl.reset_at, "2023-11-14T22:15:20Z");
});

test("enrichModelsWithAA matches manual, base effort, and version boundaries", () => {
  const aaModels = [
    H.normalizeAAModel({
      slug: "claude-haiku-5-5-high",
      name: "Claude Haiku 5.5 (high)",
      evaluations: {
        artificial_analysis_intelligence_index: 30,
        artificial_analysis_coding_index: 34.5,
        artificial_analysis_agentic_index: 28,
      },
      pricing: { price_1m_input_tokens: 0.25, price_1m_output_tokens: 1.25 },
    }),
    H.normalizeAAModel({
      slug: "gpt-6-2-sol-medium",
      name: "GPT-6.2 Sol (medium)",
      evaluations: { artificial_analysis_intelligence_index: 52 },
      pricing: { price_1m_input_tokens: 2, price_1m_output_tokens: 10 },
    }),
  ];
  const custom = [
    { id: "h55", name: "Claude Haiku 5.5", provider: "Copilot", input_cost: 0.1, cached_cost: 0.01, output_cost: 0.5, status: "yes", note: "", aa_slug: null },
    { id: "h45", name: "Claude Haiku 4.5", provider: "Copilot", input_cost: 1.0, cached_cost: null, output_cost: 5.0, status: "avoid", note: "", aa_slug: null },
    { id: "custom-sol", name: "My Sol", provider: "Custom", input_cost: 2.0, cached_cost: null, output_cost: 10.0, status: "try", note: "", aa_slug: "gpt-6-2-sol-medium" },
  ];
  const enriched = H.enrichModelsWithAA(custom, aaModels);
  assert.equal(enriched[0].match_type, "base");
  assert.equal(enriched[0].aa_match.coding_index, 34.5);
  assert.equal(enriched[0].cost_delta_pct, -60);
  assert.equal(enriched[1].match_type, "unmatched");
  assert.equal(enriched[1].aa_match, null);
  assert.equal(enriched[2].match_type, "manual");
  assert.equal(enriched[2].aa_match.slug, "gpt-6-2-sol-medium");
});
