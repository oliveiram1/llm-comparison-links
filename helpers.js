// @ts-check
(function (root) {
  const EFFORT_SUFFIX_RE = /\s*\((max|xhigh|high|medium|low|non-reasoning|reasoning|default)\)\s*$/i;
  const AA_CACHE_TTL_SECONDS = 7 * 24 * 60 * 60; // 7 days (weekly cadence)

  /**
   * @typedef {{
   *   id?: string | null,
   *   slug: string,
   *   name: string,
   *   creator: string | null,
   *   intelligence_index: number | null,
   *   coding_index: number | null,
   *   agentic_index: number | null,
   *   math_index: number | null,
   *   output_tokens_per_second: number | null,
   *   ttft_seconds: number | null,
   *   time_to_first_answer_seconds: number | null,
   *   time_per_task_seconds: number | null,
   *   price_1m_input_tokens: number | null,
   *   price_1m_output_tokens: number | null,
   *   price_1m_blended_3_to_1: number | null
   * }} AAModel
   *
   * @typedef {{
   *   id: string,
   *   name: string,
   *   provider: string,
   *   input_cost: number,
   *   cached_cost: number | null,
   *   output_cost: number,
   *   custom_blended_cost?: number | null,
   *   status: string,
   *   note: string,
   *   aa_slug: string | null,
   *   match_type?: string,
   *   aa_variant_count?: number,
   *   cost_delta_pct?: number | null,
   *   aa_match?: AAModel | null
   * }} TrackerModel
   *
   * @typedef {{
   *   limit: number | null,
   *   remaining: number | null,
   *   reset_raw: string | null,
   *   reset_at: string | null,
   *   retry_after: number | string | null
   * }} RateLimitInfo
   *
   * @typedef {{
   *   source_label: string,
   *   status: string,
   *   fetched_at: string | null,
   *   fetched_at_epoch: number | null,
   *   expires_at: string | null,
   *   ttl_seconds: number,
   *   tier: string | null,
   *   intelligence_index_version: number | string | null,
   *   rate_limit: RateLimitInfo | null,
   *   last_error: { status_code?: number, message?: string, at?: string } | null,
   *   models: AAModel[]
   * }} AACacheState
   */

  /** @param {unknown} value */
  function escapeHtml(value) {
    return String(value ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  /** @param {unknown} text */
  function slugify(text) {
    return (
      String(text || "")
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-+|-+$/g, "") || "model"
    );
  }

  /** @param {string} name @param {Set<string>} existingIds */
  function createUniqueId(name, existingIds) {
    const base = slugify(name);
    let candidate = base;
    let idx = 2;
    while (existingIds.has(candidate)) {
      candidate = `${base}-${idx++}`;
    }
    return candidate;
  }

  /** @param {...unknown} val */
  function firstNumber(...val) {
    for (const v of val) {
      if (v === null || v === undefined || typeof v === "boolean" || v === "") continue;
      const n = Number(v);
      if (Number.isFinite(n)) return n;
    }
    return null;
  }

  /**
   * @param {number | null | undefined} value
   * @param {number=} smallDecimals
   */
  function formatMoney(value, smallDecimals = 3) {
    if (value === null || value === undefined || !Number.isFinite(value)) return "—";
    if (value === 0) return "$0.00";
    if (value < 0.01) return "$" + value.toFixed(Math.max(smallDecimals, 4));
    if (value < 0.1) return "$" + value.toFixed(smallDecimals);
    return "$" + value.toFixed(2);
  }

  /** @param {number | null | undefined} value @param {number=} decimals */
  function formatMetric(value, decimals = 1) {
    if (value === null || value === undefined || !Number.isFinite(value)) return "—";
    return Number.isInteger(value) ? String(value) : value.toFixed(decimals);
  }

  /** @param {number | null | undefined} seconds */
  function formatDurationSeconds(seconds) {
    if (seconds === null || seconds === undefined || !Number.isFinite(seconds)) return "—";
    if (seconds < 60) return `${seconds.toFixed(seconds < 10 ? 2 : 1)}s`;
    const mins = Math.floor(seconds / 60);
    const rem = Math.round(seconds % 60);
    return `${mins}m ${rem}s`;
  }

  /** @param {number | null | undefined} totalSeconds */
  function formatTtl(totalSeconds) {
    if (totalSeconds === null || totalSeconds === undefined || !Number.isFinite(totalSeconds)) return "—";
    const s = Math.max(0, Math.floor(totalSeconds));
    const days = Math.floor(s / 86400);
    const hours = Math.floor((s % 86400) / 3600);
    const mins = Math.floor((s % 3600) / 60);
    if (days > 0) return `${days}d ${hours}h`;
    if (hours > 0) return `${hours}h ${mins}m`;
    if (mins > 0) return `${mins}m`;
    return `${s}s`;
  }

  /** @param {number | null | undefined} pct */
  function formatDeltaPct(pct) {
    if (pct === null || pct === undefined || !Number.isFinite(pct)) return "";
    const rounded = Math.round(pct);
    if (rounded === 0) return "0% vs AA";
    return `${rounded > 0 ? "+" : ""}${rounded}% vs AA`;
  }

  /**
   * @param {number | null | undefined} inputCost
   * @param {number | null | undefined} outputCost
   */
  function computeBlendedCost(inputCost, outputCost) {
    if (
      inputCost === null ||
      inputCost === undefined ||
      outputCost === null ||
      outputCost === undefined ||
      !Number.isFinite(inputCost) ||
      !Number.isFinite(outputCost)
    ) {
      return null;
    }
    return Number(((3 * inputCost + outputCost) / 4).toFixed(6));
  }

  /**
   * @template T
   * @param {T[]} items
   * @param {(item: T) => string} getId
   * @param {(item: T) => number | null | undefined} getCost
   * @param {(item: T) => number | null | undefined} getMetric
   * @returns {Set<string>}
   */
  function computeFrontierIds(items, getId, getCost, getMetric) {
    const valid = items
      .map((item) => ({
        id: getId(item),
        cost: getCost(item),
        metric: getMetric(item),
      }))
      .filter(
        (x) =>
          typeof x.cost === "number" &&
          Number.isFinite(x.cost) &&
          x.cost > 0 &&
          typeof x.metric === "number" &&
          Number.isFinite(x.metric)
      )
      .sort(
        (a, b) =>
          /** @type {number} */ (a.cost) - /** @type {number} */ (b.cost) ||
          /** @type {number} */ (b.metric) - /** @type {number} */ (a.metric)
      );

    const keep = new Set();
    let best = -Infinity;
    for (const pt of valid) {
      if (/** @type {number} */ (pt.metric) > best) {
        keep.add(pt.id);
        best = /** @type {number} */ (pt.metric);
      }
    }
    return keep;
  }

  /**
   * @param {{ models?: Record<string, { in: number, out: number }> }} ratesJson
   * @param {Record<string, { status?: string, note?: string }>} recsJson
   * @param {{ rows?: Array<{ copilot?: string, cached?: number | null }> }} snapshotJson
   * @returns {TrackerModel[]}
   */
  function seedModelsFromStatic(ratesJson, recsJson, snapshotJson) {
    const cachedByName = /** @type {Record<string, number | null>} */ ({});
    for (const row of snapshotJson?.rows || []) {
      if (row.copilot && row.cached !== null && row.cached !== undefined && !(row.copilot in cachedByName)) {
        cachedByName[row.copilot] = Number(row.cached);
      }
    }
    const usedIds = new Set();
    const out = [];
    for (const [name, rate] of Object.entries(ratesJson?.models || {})) {
      const rec = recsJson?.[name] || {};
      const id = createUniqueId(name, usedIds);
      usedIds.add(id);
      const inputCost = Number((Number(rate.in || 0) / 100).toFixed(6));
      const outputCost = Number((Number(rate.out || 0) / 100).toFixed(6));
      out.push({
        id,
        name,
        provider: "GitHub Copilot",
        input_cost: inputCost,
        cached_cost: cachedByName[name] ?? null,
        output_cost: outputCost,
        custom_blended_cost: computeBlendedCost(inputCost, outputCost),
        status: rec.status || "untested",
        note: rec.note || "",
        aa_slug: null,
        match_type: "unmatched",
        aa_match: null,
        aa_variant_count: 0,
        cost_delta_pct: null,
      });
    }
    return out;
  }

  /**
   * Normalize either a pre-normalized AA model or raw AA API v2 model object.
   * @param {Record<string, any>} item
   * @returns {AAModel}
   */
  function normalizeAAModel(item) {
    const evals = item && typeof item.evaluations === "object" && item.evaluations ? item.evaluations : {};
    const pricing = item && typeof item.pricing === "object" && item.pricing ? item.pricing : {};
    const perfV3 = item && typeof item.performance_v3 === "object" && item.performance_v3 ? item.performance_v3 : {};
    const perfLegacy = item && typeof item.performance === "object" && item.performance ? item.performance : {};
    const creatorObj = item && typeof item.model_creator === "object" && item.model_creator ? item.model_creator : {};

    const inPrice = firstNumber(item.price_1m_input_tokens, pricing.price_1m_input_tokens);
    const outPrice = firstNumber(item.price_1m_output_tokens, pricing.price_1m_output_tokens);
    let blendedPrice = firstNumber(item.price_1m_blended_3_to_1, pricing.price_1m_blended_3_to_1);
    if (blendedPrice === null && inPrice !== null && outPrice !== null) {
      blendedPrice = Number(((3 * inPrice + outPrice) / 4).toFixed(6));
    }

    return {
      id: item.id ?? null,
      slug: String(item.slug || "").trim(),
      name: String(item.name || item.slug || "").trim(),
      creator: String(item.creator || creatorObj.name || "").trim() || null,
      intelligence_index: firstNumber(
        item.intelligence_index,
        evals.artificial_analysis_intelligence_index,
        evals.intelligence_index
      ),
      coding_index: firstNumber(item.coding_index, evals.artificial_analysis_coding_index, evals.coding_index),
      agentic_index: firstNumber(item.agentic_index, evals.artificial_analysis_agentic_index, evals.agentic_index),
      math_index: firstNumber(item.math_index, evals.artificial_analysis_math_index, evals.math_index),
      output_tokens_per_second: firstNumber(
        item.output_tokens_per_second,
        perfV3.mean_output_tokens_per_second,
        perfLegacy.median_output_tokens_per_second,
        item.median_output_tokens_per_second
      ),
      ttft_seconds: firstNumber(
        item.ttft_seconds,
        perfV3.mean_time_to_first_token_seconds,
        perfLegacy.median_time_to_first_token_seconds,
        item.median_time_to_first_token_seconds
      ),
      time_to_first_answer_seconds: firstNumber(
        item.time_to_first_answer_seconds,
        perfV3.mean_time_to_first_answer_token_seconds,
        perfLegacy.median_time_to_first_answer_token_seconds
      ),
      time_per_task_seconds: firstNumber(
        item.time_per_task_seconds,
        perfV3.time_per_task_seconds,
        perfLegacy.median_end_to_end_response_time_seconds
      ),
      price_1m_input_tokens: inPrice,
      price_1m_output_tokens: outPrice,
      price_1m_blended_3_to_1: blendedPrice,
    };
  }

  /**
   * Parse rate-limit headers from a Fetch API Headers object (if exposed by CORS).
   * @param {Headers | Record<string, string> | null | undefined} headers
   * @param {number=} nowEpoch
   * @returns {RateLimitInfo | null}
   */
  function parseRateLimitHeaders(headers, nowEpoch) {
    if (!headers) return null;
    const nowTs = typeof nowEpoch === "number" ? nowEpoch : Math.floor(Date.now() / 1000);
    /** @type {Record<string, string>} */
    const lowered = {};
    if (typeof (/** @type {Headers} */ (headers).forEach) === "function") {
      /** @type {Headers} */ (headers).forEach((v, k) => {
        const lk = k.toLowerCase();
        if (lk.includes("ratelimit") || lk === "retry-after") lowered[lk] = String(v).trim();
      });
    } else {
      for (const [k, v] of Object.entries(headers)) {
        const lk = k.toLowerCase();
        if (lk.includes("ratelimit") || lk === "retry-after") lowered[lk] = String(v).trim();
      }
    }

    const limitRaw = lowered["x-ratelimit-limit"] || lowered["ratelimit-limit"] || null;
    const remRaw = lowered["x-ratelimit-remaining"] || lowered["ratelimit-remaining"] || null;
    const resetRaw = lowered["x-ratelimit-reset"] || lowered["ratelimit-reset"] || null;
    const retryRaw = lowered["retry-after"] || null;

    if (!limitRaw && !remRaw && !resetRaw && !retryRaw) return null;

    let resetAt = null;
    if (resetRaw) {
      const n = Number(resetRaw);
      if (Number.isFinite(n)) {
        if (n > 1e12) resetAt = new Date(n).toISOString().replace(/\.\d{3}Z$/, "Z");
        else if (n > 1e9) resetAt = new Date(n * 1000).toISOString().replace(/\.\d{3}Z$/, "Z");
        else if (n >= 0) resetAt = new Date((nowTs + n) * 1000).toISOString().replace(/\.\d{3}Z$/, "Z");
      } else {
        resetAt = resetRaw;
      }
    }

    return {
      limit: limitRaw && /^-?\d+$/.test(limitRaw) ? Number(limitRaw) : null,
      remaining: remRaw && /^-?\d+$/.test(remRaw) ? Number(remRaw) : null,
      reset_raw: resetRaw,
      reset_at: resetAt,
      retry_after: retryRaw && /^\d+$/.test(retryRaw) ? Number(retryRaw) : retryRaw,
    };
  }

  /**
   * Parse either `data/aa_benchmarks.json` or a raw AA API v2 response `{ data: [...] }`.
   * @param {Record<string, any>} raw
   * @param {string=} sourceLabel
   * @returns {AACacheState}
   */
  function parseAACachePayload(raw, sourceLabel = "Static JSON (data/aa_benchmarks.json)") {
    const rawList = Array.isArray(raw?.models) ? raw.models : Array.isArray(raw?.data) ? raw.data : [];
    const models = rawList.filter((x) => x && typeof x === "object").map(normalizeAAModel);
    const nowEpoch = Math.floor(Date.now() / 1000);
    const fetchedEpoch =
      typeof raw?.fetched_at_epoch === "number"
        ? raw.fetched_at_epoch
        : raw?.fetched_at
          ? Math.floor(Date.parse(raw.fetched_at) / 1000)
          : models.length
            ? nowEpoch
            : null;
    const ttl = typeof raw?.ttl_seconds === "number" ? raw.ttl_seconds : AA_CACHE_TTL_SECONDS;
    const fetchedAt =
      raw?.fetched_at || (fetchedEpoch ? new Date(fetchedEpoch * 1000).toISOString().replace(/\.\d{3}Z$/, "Z") : null);
    const expiresAt =
      raw?.expires_at || (fetchedEpoch ? new Date((fetchedEpoch + ttl) * 1000).toISOString().replace(/\.\d{3}Z$/, "Z") : null);

    return {
      source_label: sourceLabel,
      status: raw?.status || (models.length ? "synced" : "not_synced"),
      fetched_at: fetchedAt,
      fetched_at_epoch: Number.isFinite(fetchedEpoch) ? fetchedEpoch : null,
      expires_at: expiresAt,
      ttl_seconds: ttl,
      tier: raw?.tier ?? null,
      intelligence_index_version: raw?.intelligence_index_version ?? null,
      rate_limit: raw?.rate_limit ?? null,
      last_error: raw?.last_error ?? null,
      models,
    };
  }

  /**
   * @param {AACacheState | null} cache
   * @param {number=} nowEpoch
   */
  function getAACacheStatus(cache, nowEpoch) {
    const nowTs = typeof nowEpoch === "number" ? nowEpoch : Math.floor(Date.now() / 1000);
    if (!cache || !Array.isArray(cache.models) || cache.models.length === 0) {
      return {
        has_cache: false,
        is_fresh: false,
        age_seconds: null,
        ttl_remaining_seconds: 0,
        model_count: 0,
      };
    }
    const ttl = cache.ttl_seconds || AA_CACHE_TTL_SECONDS;
    const fetchedEpoch = cache.fetched_at_epoch;
    const age = fetchedEpoch !== null && fetchedEpoch !== undefined ? Math.max(0, Math.floor(nowTs - fetchedEpoch)) : null;
    const remaining = fetchedEpoch !== null && fetchedEpoch !== undefined ? Math.max(0, Math.floor(ttl - (nowTs - fetchedEpoch))) : 0;
    return {
      has_cache: true,
      is_fresh: Boolean(fetchedEpoch !== null && fetchedEpoch !== undefined && nowTs - fetchedEpoch < ttl),
      age_seconds: age,
      ttl_remaining_seconds: remaining,
      model_count: cache.models.length,
    };
  }

  /** @param {string} name */
  function baseAAName(name) {
    return String(name || "").replace(EFFORT_SUFFIX_RE, "").trim();
  }

  /** @param {string} text */
  function tokenize(text) {
    return String(text || "")
      .toLowerCase()
      .split(/[^a-z0-9.]+/)
      .filter(Boolean);
  }

  /** @param {AAModel[]} candidates */
  function pickRepresentative(candidates) {
    return [...candidates].sort((a, b) => {
      const ia = a.intelligence_index ?? -1;
      const ib = b.intelligence_index ?? -1;
      if (ib !== ia) return ib - ia;
      const ca = a.coding_index ?? -1;
      const cb = b.coding_index ?? -1;
      if (cb !== ca) return cb - ca;
      const sa = a.output_tokens_per_second !== null ? 1 : 0;
      const sb = b.output_tokens_per_second !== null ? 1 : 0;
      if (sb !== sa) return sb - sa;
      return String(b.slug || "").localeCompare(String(a.slug || ""));
    })[0];
  }

  /**
   * Match custom models against cached Artificial Analysis models.
   * @param {TrackerModel[]} customModels
   * @param {AAModel[]} aaModels
   * @returns {TrackerModel[]}
   */
  function enrichModelsWithAA(customModels, aaModels) {
    /** @type {Map<string, AAModel>} */
    const bySlug = new Map();
    /** @type {Map<string, AAModel[]>} */
    const byNormName = new Map();
    /** @type {Map<string, AAModel[]>} */
    const byBaseNorm = new Map();

    for (const aa of aaModels || []) {
      const slug = String(aa.slug || "").trim();
      const name = String(aa.name || "").trim();
      if (slug) bySlug.set(slug.toLowerCase(), aa);
      if (name) {
        const nk = slugify(name);
        byNormName.set(nk, [...(byNormName.get(nk) || []), aa]);
        const bk = slugify(baseAAName(name));
        byBaseNorm.set(bk, [...(byBaseNorm.get(bk) || []), aa]);
      }
    }

    return (customModels || []).map((model) => {
      const customBlended = computeBlendedCost(model.input_cost, model.output_cost);
      const aaSlug = String(model.aa_slug || "").trim();
      const modelNorm = slugify(model.name || "");

      /** @type {AAModel | null} */
      let matched = null;
      /** @type {AAModel[]} */
      let variants = [];
      let matchType = "unmatched";

      if (aaModels && aaModels.length > 0) {
        if (aaSlug && bySlug.has(aaSlug.toLowerCase())) {
          matched = bySlug.get(aaSlug.toLowerCase()) || null;
          matchType = "manual";
          variants = matched ? byBaseNorm.get(slugify(baseAAName(matched.name))) || [matched] : [];
        } else if (bySlug.has(modelNorm)) {
          matched = bySlug.get(modelNorm) || null;
          matchType = "exact";
          variants = matched ? byBaseNorm.get(slugify(baseAAName(matched.name))) || [matched] : [];
        } else if (byNormName.has(modelNorm)) {
          variants = byNormName.get(modelNorm) || [];
          matched = pickRepresentative(variants);
          matchType = "exact";
        } else if (byBaseNorm.has(modelNorm)) {
          variants = byBaseNorm.get(modelNorm) || [];
          matched = pickRepresentative(variants);
          matchType = "base";
        } else {
          const modelTokens = new Set(tokenize(model.name));
          const modelNums = new Set([...modelTokens].filter((t) => /\d/.test(t)));
          let bestOverlap = 0;
          let bestDiff = Infinity;
          /** @type {AAModel[]} */
          let bestGroup = [];

          for (const [baseKey, group] of byBaseNorm.entries()) {
            const baseTokens = new Set(tokenize(group[0]?.name || baseKey));
            const baseNums = new Set([...baseTokens].filter((t) => /\d/.test(t)));
            if (modelNums.size > 0) {
              if (modelNums.size !== baseNums.size || [...modelNums].some((n) => !baseNums.has(n))) {
                continue;
              }
            }
            let overlap = 0;
            for (const t of modelTokens) {
              if (baseTokens.has(t)) overlap++;
            }
            const minLen = Math.min(modelTokens.size, baseTokens.size);
            const diff = Math.abs(modelTokens.size - baseTokens.size);
            if (minLen >= 2 && overlap === minLen && (overlap > bestOverlap || (overlap === bestOverlap && diff < bestDiff))) {
              bestOverlap = overlap;
              bestDiff = diff;
              bestGroup = group;
            }
          }
          if (bestGroup.length > 0) {
            variants = bestGroup;
            matched = pickRepresentative(variants);
            matchType = "fuzzy";
          }
        }
      }

      const aaRefBlended = matched?.price_1m_blended_3_to_1 ?? null;
      let costDeltaPct = null;
      if (customBlended !== null && aaRefBlended !== null && aaRefBlended > 0) {
        costDeltaPct = Number((((customBlended - aaRefBlended) / aaRefBlended) * 100).toFixed(2));
      }

      return {
        ...model,
        custom_blended_cost: customBlended,
        match_type: matchType,
        aa_match: matched,
        aa_variant_count: variants.length,
        cost_delta_pct: costDeltaPct,
      };
    });
  }

  /**
   * Compare stored custom models against a weekly static baseline.
   * @param {TrackerModel[]} storedModels
   * @param {TrackerModel[]} baselineModels
   */
  function computeBaselineDiff(storedModels, baselineModels) {
    /** @type {Map<string, TrackerModel>} */
    const byKey = new Map();
    for (const m of storedModels || []) {
      if (m.id) byKey.set(m.id, m);
      byKey.set(`name:${slugify(m.name)}`, m);
    }
    /** @type {TrackerModel[]} */
    const added = [];
    /** @type {TrackerModel[]} */
    const rateChanged = [];
    const diffNum = (/** @type {number | null | undefined} */ a, /** @type {number | null | undefined} */ b) =>
      Math.abs(Number(a ?? -1) - Number(b ?? -1)) > 1e-6 || (a == null) !== (b == null);

    for (const b of baselineModels || []) {
      const existing = byKey.get(b.id) || byKey.get(`name:${slugify(b.name)}`);
      if (!existing) {
        added.push(b);
      } else if (
        diffNum(existing.input_cost, b.input_cost) ||
        diffNum(existing.output_cost, b.output_cost) ||
        diffNum(existing.cached_cost, b.cached_cost)
      ) {
        rateChanged.push(b);
      }
    }
    return {
      added,
      rateChanged,
      hasUpdates: added.length > 0 || rateChanged.length > 0,
    };
  }

  /**
   * Merge newly added/updated models from the weekly static baseline while preserving custom edits.
   * @param {TrackerModel[]} storedModels
   * @param {TrackerModel[]} baselineModels
   * @param {{ updateRates?: boolean }=} options
   * @returns {TrackerModel[]}
   */
  function mergeStaticBaseline(storedModels, baselineModels, options) {
    const updateRates = options?.updateRates !== false;
    /** @type {Map<string, TrackerModel>} */
    const baseByKey = new Map();
    for (const b of baselineModels || []) {
      baseByKey.set(b.id, b);
      baseByKey.set(`name:${slugify(b.name)}`, b);
    }

    const usedIds = new Set();
    const merged = (storedModels || []).map((m) => {
      usedIds.add(m.id);
      const b = baseByKey.get(m.id) || baseByKey.get(`name:${slugify(m.name)}`);
      if (b && updateRates) {
        return {
          ...m,
          input_cost: b.input_cost,
          cached_cost: b.cached_cost,
          output_cost: b.output_cost,
          custom_blended_cost: computeBlendedCost(b.input_cost, b.output_cost),
        };
      }
      return m;
    });

    for (const b of baselineModels || []) {
      const exists = merged.some((m) => m.id === b.id || slugify(m.name) === slugify(b.name));
      if (!exists) {
        const id = usedIds.has(b.id) ? createUniqueId(b.name, usedIds) : b.id;
        usedIds.add(id);
        merged.push({ ...b, id });
      }
    }
    return merged;
  }

  const exported = {
    AA_CACHE_TTL_SECONDS,
    escapeHtml,
    slugify,
    createUniqueId,
    formatMoney,
    formatMetric,
    formatDurationSeconds,
    formatTtl,
    formatDeltaPct,
    computeBlendedCost,
    computeFrontierIds,
    seedModelsFromStatic,
    normalizeAAModel,
    parseRateLimitHeaders,
    parseAACachePayload,
    getAACacheStatus,
    enrichModelsWithAA,
    computeBaselineDiff,
    mergeStaticBaseline,
  };

  if (typeof module !== "undefined" && module.exports) {
    module.exports = exported;
  } else {
    // @ts-ignore
    root.TrackerHelpers = exported;
  }
})(typeof globalThis !== "undefined" ? globalThis : window);
