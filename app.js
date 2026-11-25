// @ts-check
(function () {
  /** @type {typeof import('./helpers.js')} */
  // @ts-ignore
  const H = window.TrackerHelpers;

  const AA_API_V2_FREE_URL = "https://artificialanalysis.ai/api/v2/language/models/free";
  const CUSTOM_MODELS_KEY = "ikea_model_tracker_custom_models_v1";
  const BROWSER_AA_CACHE_KEY = "ikea_model_tracker_aa_cache_v1";
  const BROWSER_API_KEY_STORAGE = "ikea_model_tracker_aa_key_v1";
  const HIDDEN_MODELS_KEY = "ikea_model_tracker_hidden_models_v1";

  const STATUS_LABEL = { yes: "Yes", situational: "Situational", try: "Try", avoid: "Avoid", untested: "Unreviewed" };
  const STATUS_COLOR = { yes: "#34d399", situational: "#fbbf24", try: "#60a5fa", avoid: "#f87171", untested: "#94a3b8" };
  const AA_ACCENT_COLOR = "#8842fd";
  const STATUS_ORDER = ["yes", "situational", "try", "untested", "avoid"];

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
   *
   * @typedef {HTMLElement & { showModal: () => void, close: () => void }} DialogEl
   * @typedef {{
   *   source: string,
   *   updated_at: string | null,
   *   baseline_models: TrackerModel[],
   *   raw_models: TrackerModel[],
   *   models: TrackerModel[],
   *   static_aa_cache: AACacheState,
   *   active_aa_cache: AACacheState
   * }} AppState
   */

  /** @type {AppState} */
  let state = {
    source: "data/rates.json",
    updated_at: null,
    baseline_models: [],
    raw_models: [],
    models: [],
    static_aa_cache: H.parseAACachePayload({ models: [] }),
    active_aa_cache: H.parseAACachePayload({ models: [] }),
  };

  let sortKey = "custom_blended_cost";
  let sortDir = 1;
  /** @type {(() => Promise<void>) | null} */
  let pendingConfirmAction = null;
  /** @type {Set<string>} */
  let hiddenModelIds = loadHiddenModelIds();

  /** @returns {Set<string>} */
  function loadHiddenModelIds() {
    try {
      const raw = localStorage.getItem(HIDDEN_MODELS_KEY);
      if (!raw) return new Set();
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? new Set(parsed.map(String)) : new Set();
    } catch {
      return new Set();
    }
  }

  function saveHiddenModelIds() {
    try {
      localStorage.setItem(HIDDEN_MODELS_KEY, JSON.stringify([...hiddenModelIds]));
    } catch {
      // ignore storage errors
    }
  }

  /** @param {string} id */
  function el(id) {
    const node = document.getElementById(id);
    if (!node) throw new Error(`Missing element #${id}`);
    return node;
  }

  /**
   * @param {string} message
   * @param {"info" | "warn" | "error" | "ok"} kind
   * @param {boolean=} showSettingsBtn
   * @param {boolean=} showMergeBaselineBtn
   */
  function showBanner(message, kind = "info", showSettingsBtn = false, showMergeBaselineBtn = false) {
    const banner = el("status-banner");
    banner.className = `banner banner-${kind}`;
    const actions = [
      showMergeBaselineBtn ? '<button type="button" class="btn btn-small btn-primary" data-action="merge-baseline">Merge Weekly Baseline</button>' : "",
      showSettingsBtn ? '<button type="button" class="btn btn-small btn-secondary" data-action="open-settings">Open Cache &amp; Settings</button>' : "",
    ]
      .filter(Boolean)
      .join(" ");
    banner.innerHTML = `<span>${H.escapeHtml(message)}</span>${actions ? `<div>${actions}</div>` : ""}`;
    banner.classList.remove("hidden");
  }

  function hideBanner() {
    el("status-banner").classList.add("hidden");
  }

  function getSavedApiKey() {
    try {
      return (localStorage.getItem(BROWSER_API_KEY_STORAGE) || "").trim();
    } catch {
      return "";
    }
  }

  /** @param {string} key */
  function maskKey(key) {
    if (!key) return "";
    return key.length <= 8 ? "Configured" : `${key.slice(0, 3)}...${key.slice(-4)}`;
  }

  /** @returns {TrackerModel[] | null} */
  function loadStoredCustomModels() {
    try {
      const raw = localStorage.getItem(CUSTOM_MODELS_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : null;
    } catch {
      return null;
    }
  }

  /** @param {TrackerModel[]} models */
  function saveStoredCustomModels(models) {
    localStorage.setItem(CUSTOM_MODELS_KEY, JSON.stringify(models));
  }

  /** @returns {AACacheState | null} */
  function loadBrowserAACache() {
    try {
      const raw = localStorage.getItem(BROWSER_AA_CACHE_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      return parsed && typeof parsed === "object" ? H.parseAACachePayload(parsed, "Browser localStorage cache") : null;
    } catch {
      return null;
    }
  }

  /** @param {AACacheState} cache */
  function saveBrowserAACache(cache) {
    localStorage.setItem(BROWSER_AA_CACHE_KEY, JSON.stringify(cache));
  }

  function recomputeAndRender() {
    const browserCache = loadBrowserAACache();
    const activeCache = browserCache && browserCache.models.length > 0 ? browserCache : state.static_aa_cache;
    state.active_aa_cache = activeCache;
    state.models = H.enrichModelsWithAA(state.raw_models, activeCache.models);
    renderAll();
  }

  async function loadInitialState() {
    const [ratesRes, recsRes, snapshotRes, aaCacheRes] = await Promise.all([
      fetch("data/rates.json"),
      fetch("data/recommendations.json"),
      fetch("data/models.json"),
      fetch("data/aa_benchmarks.json").catch(() => null),
    ]);

    const ratesJson = await ratesRes.json();
    const recsJson = await recsRes.json();
    const snapshotJson = await snapshotRes.json();
    const aaJson = aaCacheRes && aaCacheRes.ok ? await aaCacheRes.json().catch(() => ({ models: [] })) : { models: [] };

    const seeded = H.seedModelsFromStatic(ratesJson, recsJson, snapshotJson);
    const storedModels = loadStoredCustomModels();

    state.source = ratesJson.source || "data/rates.json";
    state.updated_at = snapshotJson.generated || null;
    state.baseline_models = seeded;
    state.raw_models = storedModels || seeded;
    state.static_aa_cache = H.parseAACachePayload(aaJson, "Static JSON (data/aa_benchmarks.json)");

    recomputeAndRender();

    const cacheStatus = H.getAACacheStatus(state.active_aa_cache);
    const baselineDiff = storedModels ? H.computeBaselineDiff(storedModels, seeded) : { added: [], rateChanged: [], hasUpdates: false };
    if (baselineDiff.hasUpdates) {
      showBanner(
        `Weekly static baseline (data/rates.json) has ${baselineDiff.added.length} new model(s) and ${baselineDiff.rateChanged.length} rate update(s) compared to your browser overrides.`,
        "info",
        true,
        true
      );
    } else if (!cacheStatus.has_cache) {
      showBanner(
        "Static AA benchmark cache (data/aa_benchmarks.json) is not synced yet. Refresh it via scripts/model_cost_report.py --weekly, import a JSON export, or sync in Cache & Settings—no benchmark numbers are fabricated.",
        "warn",
        true
      );
    } else {
      hideBanner();
    }
  }

  /** @param {TrackerModel} m @param {string} metricKey */
  function getMetricValue(m, metricKey) {
    const aa = m.aa_match;
    if (!aa) return null;
    // @ts-ignore
    const val = aa[metricKey];
    return typeof val === "number" && Number.isFinite(val) ? val : null;
  }

  /** @param {TrackerModel} m @param {string} costKey */
  function getCostValue(m, costKey) {
    if (costKey === "input_cost") return m.input_cost;
    if (costKey === "aa_blended_cost") {
      return m.aa_match?.price_1m_blended_3_to_1 ?? null;
    }
    return m.custom_blended_cost ?? H.computeBlendedCost(m.input_cost, m.output_cost);
  }

  function renderStatusCards() {
    const cache = state.active_aa_cache;
    const status = H.getAACacheStatus(cache);
    const matchedCount = state.models.filter((m) => m.aa_match !== null && m.aa_match !== undefined).length;

    el("meta").textContent = `${state.models.length} models • ${matchedCount} AA matched${state.updated_at ? ` • Snapshot ${state.updated_at}` : ""}`;
    el("rate-source").textContent = state.source || "custom model list";

    const dot = el("aa-status-dot");
    const pillText = el("aa-status-text");
    if (status.has_cache) {
      dot.className = `status-dot ${status.is_fresh ? "ok" : "warn"}`;
      pillText.textContent = status.is_fresh
        ? `AA: ${status.model_count} models (${H.formatTtl(status.ttl_remaining_seconds)} left)`
        : `AA: Expired (${status.model_count} models)`;
    } else {
      dot.className = "status-dot warn";
      pillText.textContent = "AA: Not synced";
    }
  }

  /** @param {string} id @param {boolean} visible */
  function setModelVisibility(id, visible) {
    if (visible) {
      hiddenModelIds.delete(id);
    } else {
      hiddenModelIds.add(id);
    }
    saveHiddenModelIds();
    renderModelToggles();
    renderChart();
    renderTable();
  }

  function renderModelToggles() {
    const listEl = el("model-toggles-list");
    const countEl = el("visible-models-count");
    const sorted = [...state.models].sort(
      (a, b) =>
        (a.custom_blended_cost ?? H.computeBlendedCost(a.input_cost, a.output_cost) ?? Infinity) -
          (b.custom_blended_cost ?? H.computeBlendedCost(b.input_cost, b.output_cost) ?? Infinity) ||
        a.name.localeCompare(b.name)
    );
    const visibleCount = sorted.filter((m) => !hiddenModelIds.has(m.id)).length;
    countEl.textContent = `${visibleCount} / ${sorted.length} visible`;

    if (!sorted.length) {
      listEl.innerHTML = `<div class="hint">No models yet. Click <strong>+ Add Model</strong>.</div>`;
      return;
    }

    listEl.innerHTML = sorted
      .map((m) => {
        const isVisible = !hiddenModelIds.has(m.id);
        const blended = m.custom_blended_cost ?? H.computeBlendedCost(m.input_cost, m.output_cost);
        // @ts-ignore
        const dotColor = STATUS_COLOR[m.status] || STATUS_COLOR.untested;
        return `<label class="model-toggle-item${isVisible ? "" : " is-hidden"}">
          <span class="model-toggle-left">
            <input type="checkbox" data-toggle-model-id="${H.escapeHtml(m.id)}" ${isVisible ? "checked" : ""}>
            <span class="model-dot" style="background:${dotColor}"></span>
            <span class="model-toggle-name" title="${H.escapeHtml(m.name)}">${H.escapeHtml(m.name)}</span>
          </span>
          <span class="model-toggle-cost">${H.formatMoney(blended)}</span>
        </label>`;
      })
      .join("");
  }

  function getChartComponentFlags() {
    return {
      frontier: /** @type {HTMLInputElement} */ (el("toggle-frontier")).checked,
      labels: /** @type {HTMLInputElement} */ (el("toggle-labels")).checked,
      grid: /** @type {HTMLInputElement} */ (el("toggle-grid")).checked,
      statusColors: /** @type {HTMLInputElement} */ (el("toggle-status-colors")).checked,
    };
  }

  /** @param {string} costKey @param {string} metricKey */
  function getPlottablePoints(costKey, metricKey, includeHidden = false) {
    return state.models
      .filter((m) => includeHidden || !hiddenModelIds.has(m.id))
      .map((m) => ({
        model: m,
        x: getCostValue(m, costKey),
        y: getMetricValue(m, metricKey),
      }))
      .filter((p) => typeof p.x === "number" && Number.isFinite(p.x) && p.x > 0 && typeof p.y === "number" && Number.isFinite(p.y));
  }

  function renderChart() {
    const ySelect = /** @type {HTMLSelectElement} */ (el("chart-y"));
    const xSelect = /** @type {HTMLSelectElement} */ (el("chart-x"));
    const metricKey = ySelect.value;
    const costKey = xSelect.value;
    const chartEl = el("chart");
    const tooltipEl = el("chart-tooltip");
    tooltipEl.classList.add("hidden");

    const allPlottable = getPlottablePoints(costKey, metricKey, true);
    const pts = allPlottable.filter((p) => !hiddenModelIds.has(p.model.id));

    if (!allPlottable.length) {
      const msg = state.active_aa_cache.models.length
        ? "No matched custom models have non-zero cost and data for this selected metric."
        : "No Artificial Analysis benchmark data loaded yet. Sync AA or import a benchmark JSON file in Settings to plot live scores against your custom costs.";
      chartEl.innerHTML = `<div class="chart-empty"><p>${H.escapeHtml(msg)}</p><button type="button" class="btn btn-secondary btn-small" data-action="open-settings">Open Cache &amp; Settings</button></div>`;
      return;
    }

    if (!pts.length) {
      chartEl.innerHTML = `<div class="chart-empty"><p>All plottable models are currently hidden.</p><button type="button" class="btn btn-secondary btn-small" id="btn-empty-show-all">Show All Models</button></div>`;
      return;
    }

    const flags = getChartComponentFlags();
    const fr = H.computeFrontierIds(
      pts,
      (p) => p.model.id,
      (p) => p.x,
      (p) => p.y
    );

    const W = 980,
      H_PX = 420,
      L = 68,
      R = 28,
      T = 22,
      B = 50;
    const xs = pts.map((p) => /** @type {number} */ (p.x));
    const ys = pts.map((p) => /** @type {number} */ (p.y));
    const lo = Math.log10(Math.min(...xs)) - 0.25;
    const hi = Math.log10(Math.max(...xs)) + 0.25;
    const ySpan = Math.max(10, Math.max(...ys) - Math.min(...ys));
    const ymin = Math.max(0, Math.floor(Math.min(...ys) - ySpan * 0.12));
    const ymax = Math.ceil(Math.max(...ys) + ySpan * 0.15);

    /** @param {number} c */
    const px = (c) => L + ((Math.log10(c) - lo) / (hi - lo || 1)) * (W - L - R);
    /** @param {number} v */
    const py = (v) => T + ((ymax - v) / (ymax - ymin || 1)) * (H_PX - T - B);

    const front = pts.filter((p) => fr.has(p.model.id)).sort((a, b) => /** @type {number} */ (a.x) - /** @type {number} */ (b.x));
    const yStep = Math.max(5, Math.ceil((ymax - ymin) / 6 / 5) * 5);

    let svg = `<svg viewBox="0 0 ${W} ${H_PX}" role="img" aria-label="Quality versus cost scatter chart">`;
    for (let v = Math.ceil(ymin / yStep) * yStep; v <= ymax; v += yStep) {
      if (flags.grid) {
        svg += `<line x1="${L}" x2="${W - R}" y1="${py(v).toFixed(1)}" y2="${py(v).toFixed(1)}" stroke="#1e2433"/>`;
      }
      svg += `<text x="${L - 8}" y="${(py(v) + 4).toFixed(1)}" fill="#8e98ad" font-size="11.5" text-anchor="end">${v}</text>`;
    }

    for (const c of [0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1, 2.5, 5, 10, 25, 50]) {
      if (Math.log10(c) < lo || Math.log10(c) > hi) continue;
      if (flags.grid) {
        svg += `<line x1="${px(c).toFixed(1)}" x2="${px(c).toFixed(1)}" y1="${T}" y2="${H_PX - B}" stroke="#161b26"/>`;
      }
      svg += `<text x="${px(c).toFixed(1)}" y="${H_PX - B + 18}" fill="#8e98ad" font-size="11.5" text-anchor="middle">$${c}</text>`;
    }

    svg += `<line x1="${L}" x2="${W - R}" y1="${H_PX - B}" y2="${H_PX - B}" stroke="#2a3245"/>`;
    svg += `<line x1="${L}" x2="${L}" y1="${T}" y2="${H_PX - B}" stroke="#2a3245"/>`;

    const xLabel = xSelect.options[xSelect.selectedIndex]?.text || "Cost ($/1M)";
    const yLabel = ySelect.options[ySelect.selectedIndex]?.text || "Score";
    svg += `<text x="${(L + W - R) / 2}" y="${H_PX - 8}" fill="#8e98ad" font-size="12" text-anchor="middle">${H.escapeHtml(xLabel)} (log scale)</text>`;
    svg += `<text transform="translate(16 ${(T + H_PX - B) / 2}) rotate(-90)" fill="#8e98ad" font-size="12" text-anchor="middle">${H.escapeHtml(yLabel)}</text>`;

    if (flags.frontier && front.length > 1) {
      svg += `<polyline points="${front.map((p) => `${px(/** @type {number} */ (p.x)).toFixed(1)},${py(/** @type {number} */ (p.y)).toFixed(1)}`).join(" ")}" fill="none" stroke="#a78bfa" stroke-width="1.8" stroke-dasharray="5 5" opacity="0.8"/>`;
    }

    for (const p of pts) {
      const m = p.model;
      const cx = px(/** @type {number} */ (p.x));
      const cy = py(/** @type {number} */ (p.y));
      const onFront = fr.has(m.id);
      // @ts-ignore
      const fill = flags.statusColors ? (STATUS_COLOR[m.status] || STATUS_COLOR.untested) : AA_ACCENT_COLOR;
      const r = onFront && flags.frontier ? 6.5 : 5;
      const stroke = onFront && flags.frontier ? "#f3f5f9" : "#0b0d13";
      svg += `<circle class="chart-point" data-model-id="${H.escapeHtml(m.id)}" data-x-val="${H.escapeHtml(H.formatMoney(p.x))}" data-y-val="${H.escapeHtml(H.formatMetric(p.y))}" cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="${r}" fill="${fill}" stroke="${stroke}" stroke-width="1.6"/>`;
      if (flags.labels && (onFront || pts.length <= 14)) {
        svg += `<text x="${(cx + 8).toFixed(1)}" y="${(cy - 6).toFixed(1)}" fill="#e2e8f0" font-size="11" pointer-events="none">${H.escapeHtml(m.name)}</text>`;
      }
    }
    svg += "</svg>";
    chartEl.innerHTML = svg;
  }

  /** @param {TrackerModel} m */
  function sortValue(m) {
    const aa = m.aa_match;
    switch (sortKey) {
      case "name":
        return m.name.toLowerCase();
      case "input_cost":
        return m.input_cost;
      case "custom_blended_cost":
        return m.custom_blended_cost ?? H.computeBlendedCost(m.input_cost, m.output_cost) ?? Infinity;
      case "aa_name":
        return (aa?.name || "zzzz").toLowerCase();
      case "intelligence_index":
        return aa?.intelligence_index ?? -Infinity;
      case "coding_index":
        return aa?.coding_index ?? -Infinity;
      case "agentic_index":
        return aa?.agentic_index ?? -Infinity;
      case "speed":
        return aa?.output_tokens_per_second ?? -Infinity;
      case "aa_blended":
        return aa?.price_1m_blended_3_to_1 ?? Infinity;
      case "status":
        return STATUS_ORDER.indexOf(m.status);
      default:
        return m.custom_blended_cost ?? Infinity;
    }
  }

  function renderTable() {
    const q = /** @type {HTMLInputElement} */ (el("search")).value.trim().toLowerCase();
    const statusFilter = /** @type {HTMLSelectElement} */ (el("status-filter")).value;
    const matchFilter = /** @type {HTMLSelectElement} */ (el("match-filter")).value;
    const frontierOnly = /** @type {HTMLInputElement} */ (el("frontier-only")).checked;

    const fr = H.computeFrontierIds(
      state.models,
      (m) => m.id,
      (m) => m.custom_blended_cost ?? H.computeBlendedCost(m.input_cost, m.output_cost),
      (m) => m.aa_match?.intelligence_index ?? null
    );

    const visible = state.models
      .filter((m) => {
        if (q) {
          const hay = [m.name, m.provider, m.note, m.aa_match?.name || "", m.aa_match?.slug || ""].join(" ").toLowerCase();
          if (!hay.includes(q)) return false;
        }
        if (statusFilter && m.status !== statusFilter) return false;
        if (matchFilter === "matched" && !m.aa_match) return false;
        if (matchFilter === "unmatched" && m.aa_match) return false;
        if (frontierOnly && !fr.has(m.id)) return false;
        return true;
      })
      .sort((a, b) => {
        const va = sortValue(a);
        const vb = sortValue(b);
        return (va > vb ? 1 : va < vb ? -1 : 0) * sortDir;
      });

    const tbody = el("rows");
    if (!visible.length) {
      tbody.innerHTML = `<tr><td colspan="12" class="hint">No models match your current filters.</td></tr>`;
      return;
    }

    document.querySelectorAll("th[data-sort]").forEach((th) => {
      th.classList.remove("sorted-asc", "sorted-desc");
      if (th.getAttribute("data-sort") === sortKey) {
        th.classList.add(sortDir === 1 ? "sorted-asc" : "sorted-desc");
      }
    });

    const hasCache = state.active_aa_cache.models.length > 0;
    tbody.innerHTML = visible
      .map((m) => {
        const aa = m.aa_match;
        const blended = m.custom_blended_cost ?? H.computeBlendedCost(m.input_cost, m.output_cost);
        const isVisibleInGraph = !hiddenModelIds.has(m.id);
        const matchLabel = aa
          ? `${H.escapeHtml(aa.name || aa.slug || "")}<span class="sub-cell"><span class="match-badge matched">${H.escapeHtml(m.match_type || "auto")}</span>${
              m.aa_variant_count && m.aa_variant_count > 1 ? ` • ${m.aa_variant_count} AA variants` : ""
            }</span>`
          : `<span class="match-badge">${hasCache ? "Unmatched" : "Not synced"}</span>`;

        const speedLine = aa
          ? `${aa.output_tokens_per_second !== null && aa.output_tokens_per_second !== undefined ? `${H.formatMetric(aa.output_tokens_per_second, 0)} tok/s` : "—"}<span class="sub-cell">${
              aa.ttft_seconds !== null && aa.ttft_seconds !== undefined
                ? `TTFT ${H.formatDurationSeconds(aa.ttft_seconds)}`
                : aa.time_per_task_seconds !== null && aa.time_per_task_seconds !== undefined
                  ? `Task ${H.formatDurationSeconds(aa.time_per_task_seconds)}`
                  : ""
            }</span>`
          : "—";

        const deltaClass = m.cost_delta_pct !== null && m.cost_delta_pct !== undefined ? (m.cost_delta_pct > 0 ? "delta-pos" : "delta-neg") : "";
        const aaRefCell =
          aa && aa.price_1m_input_tokens !== null && aa.price_1m_input_tokens !== undefined
            ? `${H.formatMoney(aa.price_1m_input_tokens)} / ${H.formatMoney(aa.price_1m_output_tokens)}<span class="sub-cell ${deltaClass}">${H.escapeHtml(
                H.formatDeltaPct(m.cost_delta_pct)
              )}</span>`
            : "—";

        return `<tr class="${isVisibleInGraph ? "" : "row-hidden-in-graph"}">
          <td class="col-vis">
            <input type="checkbox" data-toggle-model-id="${H.escapeHtml(m.id)}" aria-label="Show ${H.escapeHtml(m.name)} in graph" ${isVisibleInGraph ? "checked" : ""}>
          </td>
          <td>
            <strong>${H.escapeHtml(m.name)}</strong>${fr.has(m.id) ? ' <span title="On Intelligence/Cost frontier">★</span>' : ""}
            <span class="sub-cell">${H.escapeHtml(m.provider)}</span>
          </td>
          <td class="num">${H.formatMoney(m.input_cost)} / ${H.formatMoney(m.cached_cost)} / ${H.formatMoney(m.output_cost)}</td>
          <td class="num">${H.formatMoney(blended)}</td>
          <td>${matchLabel}</td>
          <td class="num">${H.formatMetric(aa?.intelligence_index)}</td>
          <td class="num col-coding">${H.formatMetric(aa?.coding_index)}</td>
          <td class="num col-agentic">${H.formatMetric(aa?.agentic_index)}</td>
          <td class="num col-speed">${speedLine}</td>
          <td class="num col-aa-ref">${aaRefCell}</td>
          <td class="note"><span class="badge b-${H.escapeHtml(m.status)}">${H.escapeHtml(STATUS_LABEL[m.status] || m.status)}</span> ${H.escapeHtml(m.note)}</td>
          <td class="actions">
            <button type="button" class="btn btn-small btn-ghost" data-edit-id="${H.escapeHtml(m.id)}">Edit</button>
            <button type="button" class="btn btn-small btn-danger" data-delete-id="${H.escapeHtml(m.id)}">Delete</button>
          </td>
        </tr>`;
      })
      .join("");
  }

  function renderCatalogDatalist() {
    const dl = el("aa-catalog-list");
    dl.innerHTML = state.active_aa_cache.models
      .map((m) => `<option value="${H.escapeHtml(m.slug)}">${H.escapeHtml(m.name)}${m.creator ? ` (${H.escapeHtml(m.creator)})` : ""}</option>`)
      .join("");
  }

  function mergeBaselineUpdates() {
    if (!state.baseline_models.length) return;
    const diff = H.computeBaselineDiff(state.raw_models, state.baseline_models);
    if (!diff.hasUpdates) {
      showBanner("Your custom model list already matches the latest weekly static baseline.", "info", false);
      return;
    }
    state.raw_models = H.mergeStaticBaseline(state.raw_models, state.baseline_models, { updateRates: true });
    saveStoredCustomModels(state.raw_models);
    recomputeAndRender();
    showBanner(
      `Merged weekly static baseline (+${diff.added.length} new model(s), ${diff.rateChanged.length} rate update(s)) while keeping your custom additions and notes.`,
      "ok",
      false
    );
  }

  function renderSettingsModalInfo() {
    const key = getSavedApiKey();
    const cache = state.active_aa_cache;
    const status = H.getAACacheStatus(cache);
    const diff = H.computeBaselineDiff(state.raw_models, state.baseline_models);

    el("settings-key-status").textContent = key
      ? `Browser localStorage key: ${maskKey(key)}`
      : "No API key saved in browser localStorage.";
    el("settings-cache-summary").textContent = status.has_cache
      ? `Active source: ${cache.source_label} (${status.model_count} models, synced ${cache.fetched_at || "unknown"}). ${
          status.is_fresh ? `${H.formatTtl(status.ttl_remaining_seconds)} remaining in 7d weekly TTL.` : "Weekly cache expired (>7d)."
        }`
      : "No Artificial Analysis models cached yet (static data/aa_benchmarks.json is empty).";
    const rl = cache.rate_limit;
    el("settings-ratelimit-summary").textContent =
      rl && (rl.limit !== null || rl.remaining !== null || rl.reset_at)
        ? `Rate limit: ${rl.remaining ?? "?"} / ${rl.limit ?? "?"} remaining${rl.reset_at ? ` (resets ${rl.reset_at})` : ""}.`
        : "";
    el("settings-baseline-summary").textContent = diff.hasUpdates
      ? `Weekly baseline has ${diff.added.length} new model(s) and ${diff.rateChanged.length} rate update(s) ready to merge into your browser list.`
      : "Your browser custom model list is up to date with data/rates.json.";
    /** @type {HTMLButtonElement} */ (el("btn-merge-baseline")).disabled = !diff.hasUpdates;
  }

  function renderAll() {
    renderStatusCards();
    renderModelToggles();
    renderChart();
    renderTable();
    renderCatalogDatalist();
    renderSettingsModalInfo();
  }

  /** @param {TrackerModel | null} model */
  function openModelDialog(model) {
    const dialog = /** @type {DialogEl} */ (el("model-dialog"));
    const title = el("model-dialog-title");
    const errBox = el("model-form-error");
    errBox.classList.add("hidden");
    errBox.textContent = "";

    const creditsToggle = /** @type {HTMLInputElement} */ (el("field-credits-toggle"));
    creditsToggle.checked = false;
    updateCreditLabels();

    /** @type {HTMLInputElement} */ (el("field-id")).value = model?.id || "";
    /** @type {HTMLInputElement} */ (el("field-name")).value = model?.name || "";
    /** @type {HTMLInputElement} */ (el("field-provider")).value = model?.provider || "Custom";
    /** @type {HTMLInputElement} */ (el("field-input-cost")).value = model ? String(model.input_cost) : "";
    /** @type {HTMLInputElement} */ (el("field-cached-cost")).value =
      model && model.cached_cost !== null && model.cached_cost !== undefined ? String(model.cached_cost) : "";
    /** @type {HTMLInputElement} */ (el("field-output-cost")).value = model ? String(model.output_cost) : "";
    /** @type {HTMLSelectElement} */ (el("field-status")).value = model?.status || "try";
    /** @type {HTMLInputElement} */ (el("field-aa-slug")).value = model?.aa_slug || "";
    /** @type {HTMLTextAreaElement} */ (el("field-note")).value = model?.note || "";

    title.textContent = model ? `Edit ${model.name}` : "Add Custom Model";
    dialog.showModal();
  }

  function updateCreditLabels() {
    const isCredits = /** @type {HTMLInputElement} */ (el("field-credits-toggle")).checked;
    el("label-input-cost").textContent = isCredits ? "Input (credits/1M)" : "Input ($/1M)";
    el("label-cached-cost").textContent = isCredits ? "Cached (credits/1M)" : "Cached ($/1M)";
    el("label-output-cost").textContent = isCredits ? "Output (credits/1M)" : "Output ($/1M)";
    el("credit-preview").textContent = isCredits ? "Converted automatically: 1 credit = $0.01" : "Stored as USD per 1M tokens.";
  }

  /**
   * @param {string} title
   * @param {string} message
   * @param {() => Promise<void>} onConfirm
   */
  function openConfirmDialog(title, message, onConfirm) {
    el("confirm-dialog-title").textContent = title;
    el("confirm-dialog-message").textContent = message;
    pendingConfirmAction = onConfirm;
    /** @type {DialogEl} */ (el("confirm-dialog")).showModal();
  }

  /** @param {boolean} force */
  async function syncAAFromBrowser(force = false) {
    const status = H.getAACacheStatus(state.active_aa_cache);
    if (!force && status.is_fresh) {
      showBanner(
        `Using cached Artificial Analysis benchmarks (${status.model_count} models, ${H.formatTtl(status.ttl_remaining_seconds)} remaining in 7d weekly TTL).`,
        "ok",
        false
      );
      return;
    }

    const apiKey = getSavedApiKey();
    if (!apiKey) {
      /** @type {DialogEl} */ (el("settings-dialog")).showModal();
      showBanner(
        "No browser API key saved. Refresh data/aa_benchmarks.json via scripts/model_cost_report.py, import a JSON file, or paste a key in Cache & Settings.",
        "warn",
        false
      );
      return;
    }

    const syncBtn = /** @type {HTMLButtonElement} */ (el("btn-sync-aa"));
    const forceBtn = /** @type {HTMLButtonElement} */ (el("btn-force-sync"));
    syncBtn.disabled = true;
    forceBtn.disabled = true;

    try {
      /** @type {Record<string, any>[]} */
      const allRaw = [];
      let page = 1;
      let tier = null;
      let iiVersion = null;
      let rateLimit = null;

      while (page <= 10) {
        const url = page === 1 ? AA_API_V2_FREE_URL : `${AA_API_V2_FREE_URL}?page=${page}`;
        const res = await fetch(url, {
          headers: { "x-api-key": apiKey, Accept: "application/json" },
        });
        rateLimit = H.parseRateLimitHeaders(res.headers);
        if (!res.ok) {
          throw new Error(`Artificial Analysis API v2 returned HTTP ${res.status}.`);
        }
        const payload = await res.json();
        if (!payload || !Array.isArray(payload.data)) {
          throw new Error("Unexpected response payload from Artificial Analysis API v2.");
        }
        if (tier === null) tier = payload.tier ?? null;
        if (iiVersion === null) iiVersion = payload.intelligence_index_version ?? null;
        allRaw.push(...payload.data);
        if (!payload.pagination?.has_more) break;
        page++;
      }

      const nowEpoch = Math.floor(Date.now() / 1000);
      const cacheDoc = H.parseAACachePayload(
        {
          status: "synced",
          fetched_at: new Date(nowEpoch * 1000).toISOString().replace(/\.\d{3}Z$/, "Z"),
          fetched_at_epoch: nowEpoch,
          expires_at: new Date((nowEpoch + H.AA_CACHE_TTL_SECONDS) * 1000).toISOString().replace(/\.\d{3}Z$/, "Z"),
          ttl_seconds: H.AA_CACHE_TTL_SECONDS,
          tier,
          intelligence_index_version: iiVersion,
          rate_limit: rateLimit,
          data: allRaw,
        },
        "Browser localStorage cache"
      );

      saveBrowserAACache(cacheDoc);
      recomputeAndRender();
      showBanner(`Synced ${cacheDoc.models.length} models from Artificial Analysis API v2 into browser cache.`, "ok", false);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      const isCorsOrNetwork = err instanceof TypeError || /failed to fetch|networkerror|cors/i.test(msg);
      showBanner(
        isCorsOrNetwork
          ? "Direct browser fetch to Artificial Analysis was blocked by CORS/network policy. Run `python3 scripts/model_cost_report.py --aa-only --aa-cache data/aa_benchmarks.json` (or GitHub Actions) to update the static cache, or import an AA JSON file in Settings."
          : `Artificial Analysis sync error: ${msg}`,
        "error",
        true
      );
    } finally {
      syncBtn.disabled = false;
      forceBtn.disabled = false;
    }
  }

  /** @param {SubmitEvent} e */
  async function handleModelSubmit(e) {
    e.preventDefault();
    const errBox = el("model-form-error");
    errBox.classList.add("hidden");

    const id = /** @type {HTMLInputElement} */ (el("field-id")).value.trim();
    const name = /** @type {HTMLInputElement} */ (el("field-name")).value.trim();
    const provider = /** @type {HTMLInputElement} */ (el("field-provider")).value.trim() || "Custom";
    const isCredits = /** @type {HTMLInputElement} */ (el("field-credits-toggle")).checked;
    const scale = isCredits ? 0.01 : 1;

    const rawIn = /** @type {HTMLInputElement} */ (el("field-input-cost")).value.trim();
    const rawCached = /** @type {HTMLInputElement} */ (el("field-cached-cost")).value.trim();
    const rawOut = /** @type {HTMLInputElement} */ (el("field-output-cost")).value.trim();

    if (!name) {
      errBox.textContent = "Model name is required.";
      errBox.classList.remove("hidden");
      /** @type {HTMLInputElement} */ (el("field-name")).focus();
      return;
    }
    const inputCost = Number(rawIn) * scale;
    const outputCost = Number(rawOut) * scale;
    const cachedCost = rawCached === "" ? null : Number(rawCached) * scale;

    if (!rawIn || !Number.isFinite(inputCost) || inputCost < 0 || !rawOut || !Number.isFinite(outputCost) || outputCost < 0) {
      errBox.textContent = "Input and output costs must be valid non-negative numbers.";
      errBox.classList.remove("hidden");
      return;
    }
    if (cachedCost !== null && (!Number.isFinite(cachedCost) || cachedCost < 0)) {
      errBox.textContent = "Cached cost must be a valid non-negative number or blank.";
      errBox.classList.remove("hidden");
      return;
    }

    const nextModels = [...state.raw_models];
    const usedIds = new Set(nextModels.map((m) => m.id));
    const entry = {
      id: id || H.createUniqueId(name, usedIds),
      name,
      provider,
      input_cost: Number(inputCost.toFixed(6)),
      cached_cost: cachedCost === null ? null : Number(cachedCost.toFixed(6)),
      output_cost: Number(outputCost.toFixed(6)),
      status: /** @type {HTMLSelectElement} */ (el("field-status")).value,
      aa_slug: /** @type {HTMLInputElement} */ (el("field-aa-slug")).value.trim() || null,
      note: /** @type {HTMLTextAreaElement} */ (el("field-note")).value.trim(),
    };

    if (id) {
      const idx = nextModels.findIndex((m) => m.id === id);
      if (idx >= 0) nextModels[idx] = { ...nextModels[idx], ...entry };
    } else {
      nextModels.push(entry);
    }

    state.raw_models = nextModels;
    saveStoredCustomModels(nextModels);
    recomputeAndRender();
    /** @type {DialogEl} */ (el("model-dialog")).close();
    showBanner(id ? `Updated "${entry.name}".` : `Added "${entry.name}".`, "ok", false);
  }

  /** @param {string} id */
  function promptDeleteModel(id) {
    const model = state.raw_models.find((m) => m.id === id);
    if (!model) return;
    openConfirmDialog(`Delete "${model.name}"?`, "This removes the custom model from your browser list.", async () => {
      state.raw_models = state.raw_models.filter((m) => m.id !== id);
      saveStoredCustomModels(state.raw_models);
      recomputeAndRender();
      showBanner(`Deleted "${model.name}".`, "info", false);
    });
  }

  function exportModelsJson() {
    const exportList = state.raw_models.map((m) => ({
      name: m.name,
      provider: m.provider,
      input_cost: m.input_cost,
      cached_cost: m.cached_cost,
      output_cost: m.output_cost,
      status: m.status,
      note: m.note,
      aa_slug: m.aa_slug,
    }));
    const blob = new Blob([JSON.stringify(exportList, null, 2) + "\n"], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "custom-ai-models.json";
    a.click();
    URL.revokeObjectURL(url);
  }

  function bindEvents() {
    el("btn-add-model").addEventListener("click", () => openModelDialog(null));
    el("btn-sync-aa").addEventListener("click", () => syncAAFromBrowser(false));
    el("btn-open-settings").addEventListener("click", () => {
      renderSettingsModalInfo();
      /** @type {DialogEl} */ (el("settings-dialog")).showModal();
    });
    el("btn-export-json").addEventListener("click", exportModelsJson);

    el("model-dialog-close").addEventListener("click", () => /** @type {DialogEl} */ (el("model-dialog")).close());
    el("model-cancel-btn").addEventListener("click", () => /** @type {DialogEl} */ (el("model-dialog")).close());
    el("settings-dialog-close").addEventListener("click", () => /** @type {DialogEl} */ (el("settings-dialog")).close());
    el("settings-done-btn").addEventListener("click", () => /** @type {DialogEl} */ (el("settings-dialog")).close());

    el("field-credits-toggle").addEventListener("change", (e) => {
      const checked = /** @type {HTMLInputElement} */ (e.target).checked;
      const factor = checked ? 100 : 0.01;
      for (const fid of ["field-input-cost", "field-cached-cost", "field-output-cost"]) {
        const inp = /** @type {HTMLInputElement} */ (el(fid));
        if (inp.value.trim() !== "") {
          const val = Number(inp.value) * factor;
          if (Number.isFinite(val)) inp.value = String(Number(val.toFixed(4)));
        }
      }
      updateCreditLabels();
    });

    el("model-form").addEventListener("submit", handleModelSubmit);

    el("api-key-form").addEventListener("submit", (e) => {
      e.preventDefault();
      const input = /** @type {HTMLInputElement} */ (el("field-api-key"));
      const key = input.value.trim();
      if (!key) {
        showBanner("Please enter a non-empty Artificial Analysis API key.", "warn", false);
        return;
      }
      localStorage.setItem(BROWSER_API_KEY_STORAGE, key);
      input.value = "";
      renderAll();
      showBanner("Saved Artificial Analysis API key in browser localStorage.", "ok", false);
    });

    el("btn-clear-key").addEventListener("click", () => {
      localStorage.removeItem(BROWSER_API_KEY_STORAGE);
      renderAll();
      showBanner("Cleared browser-stored Artificial Analysis API key.", "info", false);
    });

    el("btn-force-sync").addEventListener("click", async () => {
      /** @type {DialogEl} */ (el("settings-dialog")).close();
      await syncAAFromBrowser(true);
    });

    el("btn-clear-browser-aa").addEventListener("click", () => {
      localStorage.removeItem(BROWSER_AA_CACHE_KEY);
      recomputeAndRender();
      showBanner("Cleared browser AA override; using static data/aa_benchmarks.json.", "info", false);
    });

    el("import-aa-file-input").addEventListener("change", async (e) => {
      const input = /** @type {HTMLInputElement} */ (e.target);
      const file = input.files?.[0];
      if (!file) return;
      try {
        const parsed = JSON.parse(await file.text());
        const cacheDoc = H.parseAACachePayload(parsed, `Imported JSON (${file.name})`);
        if (!cacheDoc.models.length) {
          throw new Error("No Artificial Analysis models found in imported JSON.");
        }
        saveBrowserAACache(cacheDoc);
        recomputeAndRender();
        /** @type {DialogEl} */ (el("settings-dialog")).close();
        showBanner(`Loaded ${cacheDoc.models.length} Artificial Analysis models from ${file.name}.`, "ok", false);
      } catch (err) {
        showBanner(err instanceof Error ? err.message : "Failed to import AA benchmark JSON.", "error", false);
      } finally {
        input.value = "";
      }
    });

    el("btn-merge-baseline").addEventListener("click", () => {
      /** @type {DialogEl} */ (el("settings-dialog")).close();
      mergeBaselineUpdates();
    });

    el("btn-reset-defaults").addEventListener("click", () => {
      /** @type {DialogEl} */ (el("settings-dialog")).close();
      openConfirmDialog(
        "Reset custom models to repo defaults?",
        "This clears your browser localStorage model edits and restores defaults from data/rates.json and data/recommendations.json.",
        async () => {
          localStorage.removeItem(CUSTOM_MODELS_KEY);
          await loadInitialState();
          showBanner("Custom model list reset to repo defaults.", "info", false);
        }
      );
    });

    el("import-file-input").addEventListener("change", async (e) => {
      const input = /** @type {HTMLInputElement} */ (e.target);
      const file = input.files?.[0];
      if (!file) return;
      try {
        const parsed = JSON.parse(await file.text());
        const list = Array.isArray(parsed) ? parsed : parsed?.models;
        if (!Array.isArray(list)) throw new Error("JSON must be an array of model objects (or { models: [...] }).");
        const usedIds = new Set();
        const normalized = list.map((item) => {
          const name = String(item?.name || "").trim();
          const inputCost = Number(item?.input_cost);
          const outputCost = Number(item?.output_cost);
          if (!name || !Number.isFinite(inputCost) || inputCost < 0 || !Number.isFinite(outputCost) || outputCost < 0) {
            throw new Error(`Invalid model entry in JSON: ${name || "unnamed"}`);
          }
          const id = H.createUniqueId(name, usedIds);
          usedIds.add(id);
          return {
            id,
            name,
            provider: String(item?.provider || "Custom").trim() || "Custom",
            input_cost: Number(inputCost.toFixed(6)),
            cached_cost: item?.cached_cost === null || item?.cached_cost === undefined || item?.cached_cost === "" ? null : Number(Number(item.cached_cost).toFixed(6)),
            output_cost: Number(outputCost.toFixed(6)),
            status: String(item?.status || "untested").toLowerCase(),
            note: String(item?.note || "").trim(),
            aa_slug: item?.aa_slug ? String(item.aa_slug).trim() : null,
          };
        });
        state.raw_models = normalized;
        saveStoredCustomModels(normalized);
        recomputeAndRender();
        /** @type {DialogEl} */ (el("settings-dialog")).close();
        showBanner(`Imported ${normalized.length} custom models.`, "ok", false);
      } catch (err) {
        showBanner(err instanceof Error ? err.message : "Failed to import JSON.", "error", false);
      } finally {
        input.value = "";
      }
    });

    el("confirm-cancel-btn").addEventListener("click", () => {
      pendingConfirmAction = null;
      /** @type {DialogEl} */ (el("confirm-dialog")).close();
    });

    el("confirm-ok-btn").addEventListener("click", async () => {
      const fn = pendingConfirmAction;
      pendingConfirmAction = null;
      /** @type {DialogEl} */ (el("confirm-dialog")).close();
      if (fn) {
        try {
          await fn();
        } catch (err) {
          showBanner(err instanceof Error ? err.message : "Action failed.", "error", false);
        }
      }
    });

    document.addEventListener("click", (e) => {
      const target = /** @type {HTMLElement | null} */ (e.target);
      if (!target) return;
      const editBtn = target.closest("[data-edit-id]");
      if (editBtn) {
        const id = editBtn.getAttribute("data-edit-id");
        const model = state.raw_models.find((m) => m.id === id) || null;
        if (model) openModelDialog(model);
        return;
      }
      const delBtn = target.closest("[data-delete-id]");
      if (delBtn) {
        const id = delBtn.getAttribute("data-delete-id");
        if (id) promptDeleteModel(id);
        return;
      }
      if (target.closest('[data-action="merge-baseline"]')) {
        mergeBaselineUpdates();
        return;
      }
      if (target.closest('[data-action="open-settings"]')) {
        renderSettingsModalInfo();
        /** @type {DialogEl} */ (el("settings-dialog")).showModal();
      }
    });

    document.querySelectorAll("th[data-sort]").forEach((th) => {
      th.addEventListener("click", () => {
        const key = th.getAttribute("data-sort") || "custom_blended_cost";
        sortDir =
          sortKey === key
            ? -sortDir
            : key === "intelligence_index" || key === "coding_index" || key === "agentic_index" || key === "speed"
              ? -1
              : 1;
        sortKey = key;
        renderTable();
      });
    });

    el("filter-form").addEventListener("submit", (e) => e.preventDefault());
    for (const id of ["search", "status-filter", "match-filter", "frontier-only"]) {
      el(id).addEventListener("input", renderTable);
      el(id).addEventListener("change", renderTable);
    }
    for (const id of ["chart-y", "chart-x", "toggle-frontier", "toggle-labels", "toggle-grid", "toggle-status-colors"]) {
      el(id).addEventListener("change", renderChart);
    }

    document.addEventListener("change", (e) => {
      const target = /** @type {HTMLInputElement | null} */ (e.target);
      if (!target) return;
      const modelId = target.getAttribute("data-toggle-model-id");
      if (modelId) {
        setModelVisibility(modelId, target.checked);
        return;
      }
      const colName = target.getAttribute("data-col-toggle");
      if (colName) {
        el("leaderboard-table").classList.toggle(`hide-col-${colName}`, !target.checked);
      }
    });

    el("btn-models-all").addEventListener("click", () => {
      hiddenModelIds.clear();
      saveHiddenModelIds();
      renderModelToggles();
      renderChart();
      renderTable();
    });

    el("btn-models-none").addEventListener("click", () => {
      hiddenModelIds = new Set(state.models.map((m) => m.id));
      saveHiddenModelIds();
      renderModelToggles();
      renderChart();
      renderTable();
    });

    el("btn-models-frontier").addEventListener("click", () => {
      const ySelect = /** @type {HTMLSelectElement} */ (el("chart-y"));
      const xSelect = /** @type {HTMLSelectElement} */ (el("chart-x"));
      const pts = getPlottablePoints(xSelect.value, ySelect.value, true);
      const fr = H.computeFrontierIds(
        pts,
        (p) => p.model.id,
        (p) => p.x,
        (p) => p.y
      );
      hiddenModelIds = new Set(state.models.filter((m) => !fr.has(m.id)).map((m) => m.id));
      saveHiddenModelIds();
      renderModelToggles();
      renderChart();
      renderTable();
    });

    el("btn-models-yes").addEventListener("click", () => {
      hiddenModelIds = new Set(state.models.filter((m) => m.status !== "yes").map((m) => m.id));
      saveHiddenModelIds();
      renderModelToggles();
      renderChart();
      renderTable();
    });

    el("chart").addEventListener("click", (e) => {
      const target = /** @type {HTMLElement | null} */ (e.target);
      if (target && target.id === "btn-empty-show-all") {
        hiddenModelIds.clear();
        saveHiddenModelIds();
        renderModelToggles();
        renderChart();
        renderTable();
      }
    });

    const chartStage = el("chart");
    const tooltip = el("chart-tooltip");
    chartStage.addEventListener("mousemove", (e) => {
      const target = /** @type {Element | null} */ (e.target);
      const pt = target?.closest(".chart-point");
      if (!pt) {
        tooltip.classList.add("hidden");
        return;
      }
      const id = pt.getAttribute("data-model-id");
      const model = state.models.find((m) => m.id === id);
      if (!model) return;
      const ySelect = /** @type {HTMLSelectElement} */ (el("chart-y"));
      const xSelect = /** @type {HTMLSelectElement} */ (el("chart-x"));
      const yLabel = ySelect.options[ySelect.selectedIndex]?.text || "Metric";
      const xLabel = xSelect.options[xSelect.selectedIndex]?.text || "Cost";
      const yVal = pt.getAttribute("data-y-val") || "—";
      const xVal = pt.getAttribute("data-x-val") || "—";

      tooltip.innerHTML = `
        <div class="tt-title">${H.escapeHtml(model.name)}</div>
        <div class="tt-sub">${H.escapeHtml(model.provider)} • ${H.escapeHtml(STATUS_LABEL[model.status] || model.status)}</div>
        <div class="tt-row"><span class="tt-k">${H.escapeHtml(yLabel)}</span><span class="tt-v">${H.escapeHtml(yVal)}</span></div>
        <div class="tt-row"><span class="tt-k">${H.escapeHtml(xLabel)}</span><span class="tt-v">${H.escapeHtml(xVal)}</span></div>
      `;
      tooltip.classList.remove("hidden");

      const stageRect = chartStage.getBoundingClientRect();
      const left = Math.min(stageRect.width - 210, Math.max(8, e.clientX - stageRect.left + 14));
      const top = Math.max(8, e.clientY - stageRect.top - 18);
      tooltip.style.left = `${left}px`;
      tooltip.style.top = `${top}px`;
    });

    chartStage.addEventListener("mouseleave", () => {
      tooltip.classList.add("hidden");
    });

    const dialogCtor = /** @type {{ prototype?: object } | undefined} */ (window["HTMLDialogElement"]);
    if (dialogCtor?.prototype && !("closedBy" in dialogCtor.prototype)) {
      /** @param {PointerEvent} e @param {DialogEl} dlg */
      const outside = (e, dlg) => {
        const r = dlg.getBoundingClientRect();
        return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
      };
      for (const dlg of Array.from(document.querySelectorAll('dialog[closedby="any"]'))) {
        let pressedOutside = false;
        dlg.addEventListener("pointerdown", (e) => {
          pressedOutside = outside(/** @type {PointerEvent} */ (e), /** @type {DialogEl} */ (dlg));
        });
        dlg.addEventListener("pointerup", (e) => {
          if (pressedOutside && outside(/** @type {PointerEvent} */ (e), /** @type {DialogEl} */ (dlg))) {
            /** @type {DialogEl} */ (dlg).close();
          }
        });
      }
    }
  }

  bindEvents();
  loadInitialState();
})();
