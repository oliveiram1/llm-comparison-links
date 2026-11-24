const STATUS_LABEL = { yes: "Yes", situational: "Situational", try: "Try", avoid: "Avoid", untested: "Unreviewed" };
const STATUS_COLOR = { yes: "#59d9bc", situational: "#f4ce64", try: "#6db1ff", avoid: "#ff947c", untested: "#a9bcce" };

let rows = [];
let recs = {};
let sortKey = "cost";
let sortDir = 1;

function money(v) {
  if (v === null || v === undefined) return "n/a";
  return "$" + v.toFixed(v < 0.1 ? 3 : 2);
}

function rec(row) {
  return recs[row.copilot] || { status: "untested", note: "" };
}

function frontierLabels(list) {
  const sorted = [...list].filter(r => r.copilot_cost).sort((a, b) => a.copilot_cost - b.copilot_cost || b.index - a.index);
  const keep = new Set();
  let best = -Infinity;
  for (const r of sorted) {
    if (r.index > best) { keep.add(r.label); best = r.index; }
  }
  return keep;
}

function renderCards() {
  const order = ["yes", "situational", "try", "avoid"];
  const byModel = {};
  for (const r of rows) {
    if (!byModel[r.copilot]) byModel[r.copilot] = { row: r, rec: rec(r) };
  }
  const models = Object.values(byModel).sort((a, b) => order.indexOf(a.rec.status) - order.indexOf(b.rec.status));
  document.getElementById("cards").innerHTML = models.map(({ row, rec }) => {
    const scored = rows.filter(r => r.copilot === row.copilot && r.copilot_cost);
    const top = scored.sort((a, b) => b.index - a.index)[0];
    const stat = top ? `Top score ${top.index.toFixed(0)} (${top.label.split(" / ")[1]}), ${money(top.copilot_cost)} per task` : "No AA score yet";
    return `<div class="card status-${rec.status}">
      <span class="badge b-${rec.status}">${STATUS_LABEL[rec.status]}</span>
      <h3>${row.copilot}</h3>
      <div class="stat">${stat}</div>
      <div class="stat">$${row.input.toFixed(2)} in / $${row.output.toFixed(2)} out per 1M</div>
      <div class="note">${rec.note}</div>
    </div>`;
  }).join("");
}

function renderChart() {
  const pts = rows.filter(r => r.copilot_cost);
  if (!pts.length) { document.getElementById("chart").innerHTML = ""; return; }
  const W = 1000, H = 460, L = 70, R = 20, T = 20, B = 50;
  const xs = pts.map(r => r.copilot_cost), ys = pts.map(r => r.index);
  const lo = Math.log10(Math.min(...xs)) - 0.2, hi = Math.log10(Math.max(...xs)) + 0.2;
  const ymin = Math.min(...ys) - 5, ymax = Math.max(...ys) + 5;
  const px = c => L + (Math.log10(c) - lo) / (hi - lo) * (W - L - R);
  const py = v => T + (ymax - v) / (ymax - ymin) * (H - T - B);
  const fr = frontierLabels(pts);
  const front = pts.filter(r => fr.has(r.label)).sort((a, b) => a.copilot_cost - b.copilot_cost);

  let svg = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Quality versus cost per task">`;
  for (let v = Math.ceil(ymin / 5) * 5; v <= ymax; v += 5) {
    svg += `<line x1="${L}" x2="${W - R}" y1="${py(v)}" y2="${py(v)}" stroke="#2a3545"/>`;
    svg += `<text x="${L - 8}" y="${py(v) + 4}" fill="#a8b7ca" font-size="12" text-anchor="end">${v}</text>`;
  }
  for (const c of [0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1, 2.5, 5, 10, 25]) {
    if (Math.log10(c) < lo || Math.log10(c) > hi) continue;
    svg += `<text x="${px(c)}" y="${H - B + 20}" fill="#a8b7ca" font-size="12" text-anchor="middle">$${c}</text>`;
  }
  svg += `<text x="${(L + W - R) / 2}" y="${H - 8}" fill="#a8b7ca" font-size="13" text-anchor="middle">Cost per benchmark task (log scale)</text>`;
  svg += `<text transform="translate(18 ${(T + H - B) / 2}) rotate(-90)" fill="#a8b7ca" font-size="13" text-anchor="middle">Intelligence Index</text>`;
  if (front.length > 1) {
    svg += `<polyline points="${front.map(r => `${px(r.copilot_cost)},${py(r.index)}`).join(" ")}" fill="none" stroke="#e0e9f4" stroke-dasharray="6 6" opacity=".6"/>`;
  }
  for (const r of pts) {
    const s = rec(r).status;
    const x = px(r.copilot_cost), y = py(r.index);
    const onFront = fr.has(r.label);
    svg += `<circle cx="${x}" cy="${y}" r="${onFront ? 6 : 4.5}" fill="${STATUS_COLOR[s]}" stroke="${onFront ? "#edf2fa" : "#101722"}" stroke-width="1.5"><title>${r.label}: index ${r.index.toFixed(0)}, ${money(r.copilot_cost)} per task</title></circle>`;
    if (onFront) {
      svg += `<text x="${x + 9}" y="${y - 7}" fill="#edf2fa" font-size="11">${r.label}</text>`;
    }
  }
  svg += `</svg>`;
  document.getElementById("chart").innerHTML = svg;
}

function visibleRows() {
  const q = document.getElementById("search").value.trim().toLowerCase();
  const status = document.getElementById("status").value;
  const frontierOnly = document.getElementById("frontier").checked;
  const fr = frontierLabels(rows);
  return rows.filter(r => {
    if (q && !(r.label.toLowerCase().includes(q) || r.copilot.toLowerCase().includes(q))) return false;
    if (status && rec(r).status !== status) return false;
    if (frontierOnly && !fr.has(r.label)) return false;
    return true;
  });
}

function sortValue(r) {
  switch (sortKey) {
    case "label": return r.label;
    case "index": return r.index;
    case "minutes": return r.minutes ?? Infinity;
    case "status": return ["yes", "situational", "try", "untested", "avoid"].indexOf(rec(r).status);
    default: return r.copilot_cost ?? Infinity;
  }
}

function renderTable() {
  const fr = frontierLabels(rows);
  const list = visibleRows().sort((a, b) => {
    const va = sortValue(a), vb = sortValue(b);
    return (va > vb ? 1 : va < vb ? -1 : 0) * sortDir;
  });
  document.getElementById("rows").innerHTML = list.map(r => {
    const rc = rec(r);
    return `<tr>
      <td>${r.label}${fr.has(r.label) ? ' <span title="On the frontier">★</span>' : ""}</td>
      <td class="num">${r.index.toFixed(0)}</td>
      <td class="num">${money(r.copilot_cost)}</td>
      <td class="num">${r.minutes ? r.minutes.toFixed(1) : "n/a"}</td>
      <td class="num">$${r.input.toFixed(2)}</td>
      <td class="num">${r.cached !== null && r.cached !== undefined ? "$" + r.cached.toFixed(3) : "n/a"}</td>
      <td class="num">$${r.output.toFixed(2)}</td>
      <td class="note"><span class="badge b-${rc.status}">${STATUS_LABEL[rc.status]}</span> ${rc.note}</td>
    </tr>`;
  }).join("");
}

function bindSort() {
  document.querySelectorAll("th[data-sort]").forEach(th => {
    th.addEventListener("click", () => {
      const key = th.dataset.sort;
      sortDir = sortKey === key ? -sortDir : 1;
      sortKey = key;
      renderTable();
    });
  });
}

async function load() {
  const [modelsRes, recsRes] = await Promise.all([fetch("data/models.json"), fetch("data/recommendations.json")]);
  const data = await modelsRes.json();
  recs = await recsRes.json();
  rows = data.rows;
  document.getElementById("meta").textContent = `Updated ${data.generated}`;
  document.getElementById("rate-source").textContent = data.rate_source;
  renderCards();
  renderChart();
  renderTable();
  bindSort();
  for (const id of ["search", "status", "frontier"]) {
    document.getElementById(id).addEventListener("input", renderTable);
  }
}

load();
