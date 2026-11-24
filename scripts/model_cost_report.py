#!/usr/bin/env python3
"""Build a GitHub Copilot model cost/quality report.

Sources (fetched live, no API keys):
  - GitHub Copilot "Models and pricing" docs (per-1M-token rates, Default tier)
  - Artificial Analysis providers leaderboard (Intelligence Index, cost per task),
    read from the leaderboard HTML table.

Outputs report.md and report.svg in --out. Stdout prints the output paths.
"""

import argparse
import datetime
import html
import json
import math
import os
import re
import sys
import urllib.request

COPILOT_DOC = (
    "https://docs.github.com/api/article/body"
    "?pathname=/en/copilot/reference/copilot-billing/models-and-pricing"
)
AA_PAGE = "https://artificialanalysis.ai/leaderboards/providers"
AA_MODELS_PAGE = "https://artificialanalysis.ai/models"
UA = "Mozilla/5.0 (model-cost-report)"
DEFAULT_RATES = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "data", "rates.json")


def fetch(url):
    req = urllib.request.Request(url, headers={"User-Agent": UA})
    with urllib.request.urlopen(req, timeout=60) as r:
        return r.read().decode("utf-8", errors="replace")


def norm(name):
    return re.sub(r"[^a-z0-9]+", "-", name.lower()).strip("-")


def load_rates(path):
    with open(path) as f:
        data = json.load(f)
    return {
        norm(name): {"name": name, "input": v["in"] / 100, "output": v["out"] / 100}
        for name, v in data["models"].items()
    }, data.get("source", path)


def parse_copilot_prices(md):
    """Return {normalized_name: {name, input, cached, output}} for Default tier rows."""
    prices = {}
    for line in md.splitlines():
        if not line.startswith("|"):
            continue
        cells = [c.strip() for c in line.strip().strip("|").split("|")]
        if len(cells) < 4 or not cells[0] or cells[0].startswith("-"):
            continue
        if any("Long context" in c for c in cells):
            continue
        dollars = [c for c in cells if c.startswith("$")]
        if len(dollars) < 3:
            continue
        name = re.sub(r"\[\^[^\]]+\]", "", cells[0]).strip()
        prices[norm(name)] = {
            "name": name,
            "input": float(dollars[0].lstrip("$")),
            "cached": float(dollars[1].lstrip("$")),
            "output": float(dollars[-1].lstrip("$")),
        }
    if not prices:
        sys.exit("error: no pricing rows parsed from Copilot docs; format may have changed")
    return prices


def parse_aa(page):
    """Return AA variants from the providers leaderboard, first-party row per model/effort.

    Each variant: {base, effort, index, cost_per_task, minutes}. Trailing provider
    suffixes such as "AI Studio" are ignored and the first row per setting is kept.
    """
    rows = re.findall(r"<tr[ >].*?</tr>", page, flags=re.S)
    variants = {}
    for row in rows:
        text = html.unescape(re.sub(r"<[^>]+>", "|", row))
        parts = [p.strip() for p in text.split("|") if p.strip()]
        if len(parts) < 4:
            continue
        m = re.match(r"(.+?) \((max|xhigh|high|medium|low|non-reasoning)\)(?: .*)?$", parts[1])
        if not m or not parts[2].isdigit():
            continue
        key = (norm(m.group(1)), m.group(2))
        if key in variants:
            continue
        cost = parts[3].replace("$", "").replace(",", "")
        minutes = parts[4] if len(parts) > 4 else None
        variants[key] = {
            "base": m.group(1),
            "effort": m.group(2),
            "index": float(parts[2]),
            "cost_per_task": float(cost) if re.fullmatch(r"[0-9.]+", cost) else None,
            "minutes": float(minutes) if minutes and re.fullmatch(r"[0-9.]+", minutes) else None,
        }
    if not variants:
        sys.exit("error: no Artificial Analysis rows parsed; leaderboard format may have changed")
    return list(variants.values())


def parse_aa_mix(models_html):
    """Per release slug: AA API prices and the measured input/output cost split (max setting).

    Used to reprice AA's per-task cost at Copilot rates. Assumes each model's
    input/output token mix is the same across effort settings.
    """
    s = models_html.replace('\\"', '"')
    starts = [m.start() for m in re.finditer(r'\{"id":"[0-9a-f-]{36}","slug"', s)]
    mix = {}
    for i, st in enumerate(starts):
        end = starts[i + 1] if i + 1 < len(starts) else len(s)
        seg = s[st:end]
        rel = re.search(r'"release":\{"slug":"([^"]+)"', seg)
        p_in = re.search(r'"price1mInputTokens":([-0-9.]+)', seg)
        p_out = re.search(r'"price1mOutputTokens":([-0-9.]+)', seg)
        cost = re.search(r'"intelligenceIndexCost":\{"total":[-0-9.]+,"input":([-0-9.]+),.*?"output":([-0-9.]+)', seg)
        if not (rel and p_in and p_out and cost) or rel.group(1) in mix:
            continue
        mix[rel.group(1)] = {
            "p_in": float(p_in.group(1)),
            "p_out": float(p_out.group(1)),
            "c_in": float(cost.group(1)),
            "c_out": float(cost.group(2)),
        }
    return mix


def copilot_multiplier(mix_row, rate):
    """Scale factor from AA $/task to Copilot $/task for one model."""
    if not mix_row or not rate:
        return None
    total = mix_row["c_in"] + mix_row["c_out"]
    if total <= 0:
        return None
    mi = rate["input"] / mix_row["p_in"]
    mo = rate["output"] / mix_row["p_out"]
    return (mix_row["c_in"] * mi + mix_row["c_out"] * mo) / total


def frontier(points):
    """points: list of (cost, index, label). Return labels on the cost/quality frontier."""
    best = -1e9
    keep = set()
    for cost, index, label in sorted(points, key=lambda p: (p[0], -p[1])):
        if index > best:
            keep.add(label)
            best = index
    return keep


def svg_chart(rows):
    W, H, L, R, T, B = 1100, 700, 90, 40, 60, 90
    pts = [r for r in rows if r["copilot_cost"]]
    if not pts:
        return ""
    xs = [r["copilot_cost"] for r in pts]
    ys = [r["index"] for r in pts]
    lo, hi = math.log10(min(xs)) - 0.2, math.log10(max(xs)) + 0.2
    ymin, ymax = min(ys) - 5, max(ys) + 5

    def px(c):
        return L + (math.log10(c) - lo) / (hi - lo) * (W - L - R)

    def py(v):
        return T + (ymax - v) / (ymax - ymin) * (H - T - B)

    fr = frontier([(r["copilot_cost"], r["index"], r["label"]) for r in pts])
    fpts = sorted([r for r in pts if r["label"] in fr], key=lambda r: r["copilot_cost"])
    parts = [
        f'<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" '
        f'font-family="Arial,sans-serif">',
        f'<rect width="{W}" height="{H}" fill="#101722"/>',
        f'<text x="{L}" y="36" fill="#edf2fa" font-size="22" font-weight="bold">'
        "Copilot model options: quality vs cost per task</text>",
        f'<text x="{L}" y="{H-20}" fill="#a8b7ca" font-size="12">'
        "Cost per task at Copilot rates (AA token use x Copilot price). "
        "Log scale. Dashed line = cost/quality frontier.</text>",
    ]
    for v in range(int(ymin // 5 * 5), int(ymax) + 1, 5):
        if v < ymin:
            continue
        parts.append(f'<line x1="{L}" x2="{W-R}" y1="{py(v):.1f}" y2="{py(v):.1f}" stroke="#2a3545"/>')
        parts.append(f'<text x="{L-8}" y="{py(v)+4:.1f}" fill="#a8b7ca" font-size="12" text-anchor="end">{v}</text>')
    for c in [0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1, 2.5, 5, 10]:
        if math.log10(c) < lo or math.log10(c) > hi:
            continue
        parts.append(f'<text x="{px(c):.1f}" y="{H-B+20}" fill="#a8b7ca" font-size="12" text-anchor="middle">${c:g}</text>')
    if len(fpts) > 1:
        d = " ".join(f"{px(r['cost_per_task']):.1f},{py(r['index']):.1f}" for r in fpts)
        parts.append(f'<polyline points="{d}" fill="none" stroke="#e0e9f4" stroke-dasharray="6 6"/>')
    colors = ["#59d9bc", "#6db1ff", "#c5a0ff", "#f4ce64", "#ff947c", "#f298cf", "#a9bcce"]
    for i, r in enumerate(pts):
        color = colors[i % len(colors)]
        x, y = px(r["copilot_cost"]), py(r["index"])
        stroke = "#edf2fa" if r["label"] in fr else "#101722"
        parts.append(f'<circle cx="{x:.1f}" cy="{y:.1f}" r="6" fill="{color}" stroke="{stroke}" stroke-width="2"/>')
        parts.append(f'<text x="{x+9:.1f}" y="{y-7:.1f}" fill="#edf2fa" font-size="12">{html.escape(r["label"])}</text>')
    parts.append("</svg>")
    return "\n".join(parts)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", required=True, help="output directory")
    ap.add_argument("--models", nargs="*", help="Copilot model names to include (default: all matched)")
    ap.add_argument("--rates", default=DEFAULT_RATES, help="Copilot rate file with your org's credit costs")
    ap.add_argument("--json", help="also write the rows as JSON to this path")
    args = ap.parse_args()

    docs = parse_copilot_prices(fetch(COPILOT_DOC))
    prices, rate_source = load_rates(args.rates)
    for key, p in prices.items():
        p["cached"] = docs.get(key, {}).get("cached")
    aa = parse_aa(fetch(AA_PAGE))
    mix = parse_aa_mix(fetch(AA_MODELS_PAGE))

    rows = []
    for v in aa:
        key = norm(v["base"])
        if key not in prices:
            continue
        p = prices[key]
        if args.models and p["name"] not in args.models:
            continue
        label = f'{p["name"]} / {v["effort"]}'
        mult = copilot_multiplier(mix.get(key), p)
        rows.append({
            "copilot_cost": v["cost_per_task"] * (mult or 1.0) if v["cost_per_task"] else None,
            "label": label,
            "copilot": p["name"],
            "input": p["input"],
            "cached": p.get("cached"),
            "output": p["output"],
            "index": v["index"],
            "cost_per_task": v["cost_per_task"],
            "minutes": v["minutes"],
        })

    rows.sort(key=lambda r: (r["copilot_cost"] or 0))
    fr = frontier([(r["copilot_cost"], r["index"], r["label"]) for r in rows if r["copilot_cost"]])

    os.makedirs(args.out, exist_ok=True)
    md = ["# Copilot model cost report", "",
          "Sources: Copilot rates from the rate file above; "
          "Artificial Analysis providers leaderboard (Intelligence Index, first-party provider). $/task is AA's measured cost per benchmark task; AA's list prices match the Copilot rates, so it is the Copilot cost for that workload.", "",
          "| Model / effort | Index | $/task | Copilot in / cached / out (per 1M) | Min/task | Frontier |",
          "|---|---|---|---|---|---|"]
    for r in rows:
        md.append(
            f'| {r["label"]} | {r["index"]:.0f} | '
            f'{"$%.3f" % r["copilot_cost"] if r["copilot_cost"] else "n/a"} | '
            f'${r["input"]:.2f} / {"$%.3f" % r["cached"] if r["cached"] is not None else "n/a"} / ${r["output"]:.2f} | '
            f'{"%.1f" % r["minutes"] if r["minutes"] else "n/a"} | '
            f'{"yes" if r["label"] in fr else ""} |')
    md.insert(2, f"Copilot rates: {rate_source}. Cached-input rates come from the public docs when available.")
    md.insert(3, "")
    aa_keys = {norm(v["base"]) for v in aa}
    no_score = sorted(prices[k]["name"] for k in prices if k not in aa_keys)
    md += ["", "Copilot models with no Artificial Analysis score: " + ", ".join(no_score)]

    if args.json:
        with open(args.json, "w") as f:
            json.dump({"generated": datetime.date.today().isoformat(),
                       "rate_source": rate_source, "rows": rows,
                       "no_score": no_score}, f, indent=2)

    md_path = os.path.join(args.out, "report.md")
    svg_path = os.path.join(args.out, "report.svg")
    with open(md_path, "w") as f:
        f.write("\n".join(md) + "\n")
    with open(svg_path, "w") as f:
        f.write(svg_chart(rows))
    print(md_path)
    print(svg_path)


if __name__ == "__main__":
    main()
