#!/usr/bin/env python3
"""Build a GitHub Copilot model cost/quality report and refresh static AA API v2 cache.

Sources:
  - GitHub Copilot "Models and pricing" docs (per-1M-token rates, Default tier)
  - Artificial Analysis providers leaderboard (legacy static report mode)
  - Artificial Analysis REST API v2 (/api/v2/language/models/free with x-api-key)
    for refreshing the static JSON cache (data/aa_benchmarks.json).
"""

from __future__ import annotations

import argparse
import datetime
import html
import json
import math
import os
import re
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path
from typing import Any

COPILOT_DOC = (
    "https://docs.github.com/api/article/body"
    "?pathname=/en/copilot/reference/copilot-billing/models-and-pricing"
)
AA_PAGE = "https://artificialanalysis.ai/leaderboards/providers"
AA_MODELS_PAGE = "https://artificialanalysis.ai/models"
AA_API_V2_FREE_URL = "https://artificialanalysis.ai/api/v2/language/models/free"
AA_ATTRIBUTION_URL = "https://artificialanalysis.ai/"
AA_CACHE_TTL_SECONDS = 7 * 24 * 60 * 60  # 7 days (weekly cadence)
AA_MAX_PAGES = 10
UA = "Mozilla/5.0 (model-cost-report)"
ROOT_DIR = Path(__file__).resolve().parent.parent
DEFAULT_RATES = str(ROOT_DIR / "data" / "rates.json")
DEFAULT_MODELS_JSON = str(ROOT_DIR / "data" / "models.json")
DEFAULT_AA_CACHE = str(ROOT_DIR / "data" / "aa_benchmarks.json")


def fetch(url: str) -> str:
    req = urllib.request.Request(url, headers={"User-Agent": UA})
    with urllib.request.urlopen(req, timeout=60) as r:
        return r.read().decode("utf-8", errors="replace")


def norm(name: str) -> str:
    return re.sub(r"[^a-z0-9]+", "-", name.lower()).strip("-")


def parse_dotenv(path: Path) -> dict[str, str]:
    values: dict[str, str] = {}
    if not path.is_file():
        return values
    for raw_line in path.read_text(encoding="utf-8").splitlines():
        line = raw_line.strip()
        if not line or line.startswith("#"):
            continue
        if line.startswith("export "):
            line = line[len("export ") :].strip()
        if "=" not in line:
            continue
        key, val = line.split("=", 1)
        key = key.strip()
        val = val.strip()
        if len(val) >= 2 and ((val[0] == val[-1] == '"') or (val[0] == val[-1] == "'")):
            val = val[1:-1]
        if key:
            values[key] = val
    return values


def resolve_aa_api_key(root_dir: Path = ROOT_DIR) -> str | None:
    env_val = str(os.environ.get("ARTIFICIAL_ANALYSIS_API_KEY") or "").strip()
    if env_val:
        return env_val
    dotenv_vals = parse_dotenv(root_dir / ".env")
    dotenv_val = str(dotenv_vals.get("ARTIFICIAL_ANALYSIS_API_KEY") or "").strip()
    return dotenv_val or None


def _epoch_to_iso(epoch: float) -> str:
    return (
        datetime.datetime.fromtimestamp(epoch, tz=datetime.timezone.utc)
        .replace(microsecond=0)
        .isoformat()
        .replace("+00:00", "Z")
    )


def _first_number(*values: Any) -> float | None:
    for val in values:
        if val is None or isinstance(val, bool):
            continue
        try:
            return float(val)
        except (TypeError, ValueError):
            continue
    return None


def _first_int(value: Any) -> int | None:
    if value is None or isinstance(value, bool):
        return None
    try:
        return int(str(value).strip())
    except (TypeError, ValueError):
        return None


def parse_rate_limit_headers(headers: Any, now_epoch: float | None = None) -> dict[str, Any]:
    now_ts = now_epoch if now_epoch is not None else time.time()
    lowered: dict[str, str] = {}
    if headers is not None:
        items = headers.items() if hasattr(headers, "items") else dict(headers).items()
        for k, v in items:
            lk = str(k).lower()
            if "ratelimit" in lk or lk == "retry-after":
                lowered[lk] = str(v).strip()

    limit_raw = lowered.get("x-ratelimit-limit") or lowered.get("ratelimit-limit")
    rem_raw = lowered.get("x-ratelimit-remaining") or lowered.get("ratelimit-remaining")
    reset_raw = lowered.get("x-ratelimit-reset") or lowered.get("ratelimit-reset")
    retry_raw = lowered.get("retry-after")

    reset_at: str | None = None
    if reset_raw:
        try:
            num = float(reset_raw)
            if num > 1e12:
                reset_at = _epoch_to_iso(num / 1000.0)
            elif num > 1e9:
                reset_at = _epoch_to_iso(num)
            elif num >= 0:
                reset_at = _epoch_to_iso(now_ts + num)
        except ValueError:
            reset_at = reset_raw

    return {
        "limit": _first_int(limit_raw),
        "remaining": _first_int(rem_raw),
        "reset_raw": reset_raw,
        "reset_at": reset_at,
        "retry_after": _first_int(retry_raw) if retry_raw and retry_raw.isdigit() else retry_raw,
        "headers": lowered,
    }


def normalize_aa_v2_model(item: dict[str, Any]) -> dict[str, Any]:
    evals = item.get("evaluations") if isinstance(item.get("evaluations"), dict) else {}
    pricing = item.get("pricing") if isinstance(item.get("pricing"), dict) else {}
    perf_v3 = item.get("performance_v3") if isinstance(item.get("performance_v3"), dict) else {}
    perf_legacy = item.get("performance") if isinstance(item.get("performance"), dict) else {}
    creator_obj = item.get("model_creator") if isinstance(item.get("model_creator"), dict) else {}

    in_price = _first_number(pricing.get("price_1m_input_tokens"))
    out_price = _first_number(pricing.get("price_1m_output_tokens"))
    blended_price = _first_number(pricing.get("price_1m_blended_3_to_1"))
    if blended_price is None and in_price is not None and out_price is not None:
        blended_price = round((3.0 * in_price + out_price) / 4.0, 6)

    return {
        "id": item.get("id"),
        "slug": str(item.get("slug") or "").strip(),
        "name": str(item.get("name") or item.get("slug") or "").strip(),
        "creator": str(creator_obj.get("name") or "").strip() or None,
        "intelligence_index": _first_number(
            evals.get("artificial_analysis_intelligence_index"),
            evals.get("intelligence_index"),
        ),
        "coding_index": _first_number(
            evals.get("artificial_analysis_coding_index"),
            evals.get("coding_index"),
        ),
        "agentic_index": _first_number(
            evals.get("artificial_analysis_agentic_index"),
            evals.get("agentic_index"),
        ),
        "math_index": _first_number(
            evals.get("artificial_analysis_math_index"),
            evals.get("math_index"),
        ),
        "output_tokens_per_second": _first_number(
            perf_v3.get("mean_output_tokens_per_second"),
            perf_legacy.get("median_output_tokens_per_second"),
            item.get("median_output_tokens_per_second"),
        ),
        "ttft_seconds": _first_number(
            perf_v3.get("mean_time_to_first_token_seconds"),
            perf_legacy.get("median_time_to_first_token_seconds"),
            item.get("median_time_to_first_token_seconds"),
        ),
        "time_to_first_answer_seconds": _first_number(
            perf_v3.get("mean_time_to_first_answer_token_seconds"),
            perf_legacy.get("median_time_to_first_answer_token_seconds"),
        ),
        "time_per_task_seconds": _first_number(
            perf_v3.get("time_per_task_seconds"),
            perf_legacy.get("median_end_to_end_response_time_seconds"),
        ),
        "price_1m_input_tokens": in_price,
        "price_1m_output_tokens": out_price,
        "price_1m_blended_3_to_1": blended_price,
    }


def _build_page_url(base_url: str, page: int) -> str:
    if page <= 1:
        return base_url
    parsed = urllib.parse.urlparse(base_url)
    query = urllib.parse.parse_qs(parsed.query)
    query["page"] = [str(page)]
    new_query = urllib.parse.urlencode(query, doseq=True)
    return urllib.parse.urlunparse(parsed._replace(query=new_query))


def refresh_aa_static_cache(
    cache_path: Path,
    api_key: str | None,
    base_url: str = AA_API_V2_FREE_URL,
    ttl_seconds: int = AA_CACHE_TTL_SECONDS,
    force: bool = False,
    now_epoch: float | None = None,
) -> dict[str, Any]:
    """Fetch AA API v2 free models into a static JSON cache file, respecting the 24h TTL."""
    now_ts = now_epoch if now_epoch is not None else time.time()
    existing: dict[str, Any] | None = None
    if cache_path.is_file():
        try:
            loaded = json.loads(cache_path.read_text(encoding="utf-8"))
            if isinstance(loaded, dict):
                existing = loaded
        except (OSError, json.JSONDecodeError):
            existing = None

    if (
        not force
        and existing
        and isinstance(existing.get("models"), list)
        and existing["models"]
        and existing.get("fetched_at_epoch") is not None
        and (now_ts - float(existing["fetched_at_epoch"])) < ttl_seconds
    ):
        return {"cache_hit": True, "payload": existing}

    cleaned_key = (api_key or "").strip()
    if not cleaned_key:
        raise ValueError(
            "ARTIFICIAL_ANALYSIS_API_KEY is not set (checked environment and .env). Refusing to fabricate benchmark data."
        )

    all_raw: list[dict[str, Any]] = []
    tier: str | None = None
    ii_version: Any = None
    last_rate_limit: dict[str, Any] = {}

    page = 1
    while page <= AA_MAX_PAGES:
        req = urllib.request.Request(
            _build_page_url(base_url, page),
            headers={
                "x-api-key": cleaned_key,
                "Accept": "application/json",
                "User-Agent": "ikea-model-tracker/2.0",
            },
            method="GET",
        )
        try:
            with urllib.request.urlopen(req, timeout=30) as resp:
                last_rate_limit = parse_rate_limit_headers(resp.headers, now_epoch=now_ts)
                parsed = json.loads(resp.read().decode("utf-8", errors="replace"))
        except urllib.error.HTTPError as err:
            with err:
                rl = parse_rate_limit_headers(err.headers, now_epoch=now_ts)
                code = err.code
            if existing is not None:
                if rl:
                    existing["rate_limit"] = rl
                existing["last_error"] = {"status_code": code, "at": _epoch_to_iso(now_ts)}
                cache_path.parent.mkdir(parents=True, exist_ok=True)
                cache_path.write_text(json.dumps(existing, indent=2) + "\n", encoding="utf-8")
            raise RuntimeError(f"Artificial Analysis API v2 returned HTTP {code}.") from err

        if not isinstance(parsed, dict) or not isinstance(parsed.get("data"), list):
            raise RuntimeError("Unexpected response format from Artificial Analysis API v2.")
        if tier is None:
            tier = parsed.get("tier")
        if ii_version is None:
            ii_version = parsed.get("intelligence_index_version")
        for row in parsed["data"]:
            if isinstance(row, dict):
                all_raw.append(row)
        pagination = parsed.get("pagination") if isinstance(parsed.get("pagination"), dict) else {}
        if not pagination.get("has_more"):
            break
        page += 1

    normalized = [normalize_aa_v2_model(item) for item in all_raw]
    cache_doc = {
        "schema_version": 1,
        "status": "synced",
        "refresh_cadence": "weekly",
        "source": base_url,
        "attribution_url": AA_ATTRIBUTION_URL,
        "fetched_at": _epoch_to_iso(now_ts),
        "fetched_at_epoch": now_ts,
        "expires_at": _epoch_to_iso(now_ts + ttl_seconds),
        "ttl_seconds": ttl_seconds,
        "tier": tier,
        "intelligence_index_version": ii_version,
        "rate_limit": last_rate_limit,
        "last_error": None,
        "model_count": len(normalized),
        "models": normalized,
    }
    cache_path.parent.mkdir(parents=True, exist_ok=True)
    tmp_path = cache_path.with_suffix(".tmp")
    tmp_path.write_text(json.dumps(cache_doc, indent=2) + "\n", encoding="utf-8")
    tmp_path.replace(cache_path)
    return {"cache_hit": False, "payload": cache_doc}


def _credits_from_usd(usd: float) -> int | float:
    credits = round(usd * 100.0, 4)
    return int(credits) if credits.is_integer() else credits


def sync_rates_from_copilot_docs(
    rates_path: Path,
    docs_prices: dict[str, dict[str, Any]],
    overwrite_existing: bool = False,
) -> dict[str, int]:
    """Merge available Copilot models & rates into rates.json without clobbering manual entries unless requested."""
    if rates_path.is_file():
        data = json.loads(rates_path.read_text(encoding="utf-8"))
    else:
        data = {"source": "GitHub Copilot pricing docs (credits per 1M tokens, 1 credit = $0.01)", "models": {}}

    models = data.get("models")
    if not isinstance(models, dict):
        models = {}
        data["models"] = models

    by_norm = {norm(name): name for name in models}
    added = 0
    updated = 0
    for key, doc_row in docs_prices.items():
        credit_entry = {
            "in": _credits_from_usd(float(doc_row["input"])),
            "out": _credits_from_usd(float(doc_row["output"])),
        }
        if key not in by_norm:
            models[doc_row["name"]] = credit_entry
            by_norm[key] = doc_row["name"]
            added += 1
        elif overwrite_existing:
            existing_name = by_norm[key]
            if models.get(existing_name) != credit_entry:
                models[existing_name] = credit_entry
                updated += 1

    if added or updated:
        sorted_models = {k: models[k] for k in sorted(models, key=lambda s: s.lower())}
        data["models"] = sorted_models
        rates_path.parent.mkdir(parents=True, exist_ok=True)
        tmp_path = rates_path.with_suffix(".tmp")
        tmp_path.write_text(json.dumps(data, indent=2) + "\n", encoding="utf-8")
        tmp_path.replace(rates_path)

    return {"added": added, "updated": updated, "total": len(data["models"])}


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
    """Return AA variants from the providers leaderboard, first-party row per model/effort."""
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
    """Per release slug: AA API prices and the measured input/output cost split (max setting)."""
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
    ap.add_argument("--weekly", action="store_true", help="single-command weekly refresh (--out build --json data/models.json --aa-cache data/aa_benchmarks.json --skip-aa-if-missing-key)")
    ap.add_argument("--out", help="output directory for report.md and report.svg")
    ap.add_argument("--models", nargs="*", help="Copilot model names to include (default: all matched)")
    ap.add_argument("--rates", default=DEFAULT_RATES, help="Copilot rate file with your org's credit costs")
    ap.add_argument("--sync-rates", action="store_true", help="add newly discovered models from GitHub Copilot docs to --rates without overwriting existing entries")
    ap.add_argument("--overwrite-rates", action="store_true", help="when used with --sync-rates, also update existing matching entries in --rates")
    ap.add_argument("--json", help="also write the rows as JSON to this path")
    ap.add_argument("--aa-cache", help="refresh static Artificial Analysis API v2 JSON cache at this path")
    ap.add_argument("--aa-only", action="store_true", help="only refresh --aa-cache and skip HTML report scraping")
    ap.add_argument("--force-aa", action="store_true", help="bypass the 7-day weekly cache check when refreshing --aa-cache")
    ap.add_argument(
        "--skip-aa-if-missing-key",
        action="store_true",
        help="do not fail when ARTIFICIAL_ANALYSIS_API_KEY is missing while refreshing --aa-cache",
    )
    args = ap.parse_args()

    if args.weekly:
        args.out = args.out or str(ROOT_DIR / "build")
        args.json = args.json or DEFAULT_MODELS_JSON
        args.aa_cache = args.aa_cache or DEFAULT_AA_CACHE
        args.skip_aa_if_missing_key = True

    if args.aa_only and not args.aa_cache:
        args.aa_cache = DEFAULT_AA_CACHE

    if args.aa_cache:
        api_key = resolve_aa_api_key()
        if not api_key and args.skip_aa_if_missing_key:
            print("ARTIFICIAL_ANALYSIS_API_KEY not set; skipping static AA cache refresh.")
        else:
            res = refresh_aa_static_cache(
                Path(args.aa_cache),
                api_key=api_key,
                force=args.force_aa,
            )
            status = "cache hit (<7d)" if res["cache_hit"] else f"synced {res['payload']['model_count']} models"
            print(f"{args.aa_cache} ({status})")

    if args.aa_only:
        return

    if not args.out:
        ap.error("--out is required unless --aa-only or --weekly is set")

    docs = parse_copilot_prices(fetch(COPILOT_DOC))
    if args.sync_rates:
        sync_summary = sync_rates_from_copilot_docs(
            Path(args.rates),
            docs,
            overwrite_existing=args.overwrite_rates,
        )
        print(
            f"{args.rates} (added {sync_summary['added']}, updated {sync_summary['updated']}, total {sync_summary['total']})"
        )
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
