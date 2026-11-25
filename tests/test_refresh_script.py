from __future__ import annotations

import json
import os
import shutil
import tempfile
import threading
import unittest
from http import HTTPStatus
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

from scripts.model_cost_report import (
    AA_CACHE_TTL_SECONDS,
    parse_rate_limit_headers,
    refresh_aa_static_cache,
    resolve_aa_api_key,
    sync_rates_from_copilot_docs,
)


class MockAAUpstream:
    def __init__(self) -> None:
        self.calls: list[dict[str, str]] = []
        self.mode = "paginated"
        self.server: ThreadingHTTPServer | None = None
        self.thread: threading.Thread | None = None

    def start(self) -> str:
        parent = self

        class Handler(BaseHTTPRequestHandler):
            def address_string(self) -> str:
                return self.client_address[0]

            def log_message(self, format: str, *args: object) -> None:
                return

            def do_GET(self) -> None:
                api_key = self.headers.get("x-api-key") or ""
                parent.calls.append({"path": self.path, "x_api_key": api_key})

                if parent.mode == "429":
                    body = json.dumps({"error": "Rate limit exceeded"}).encode("utf-8")
                    self.send_response(HTTPStatus.TOO_MANY_REQUESTS)
                    self.send_header("Content-Type", "application/json")
                    self.send_header("X-RateLimit-Limit", "100")
                    self.send_header("X-RateLimit-Remaining", "0")
                    self.send_header("Retry-After", "3600")
                    self.send_header("Content-Length", str(len(body)))
                    self.end_headers()
                    self.wfile.write(body)
                    return

                if "page=2" not in self.path:
                    payload = {
                        "tier": "free",
                        "intelligence_index_version": 5,
                        "pagination": {"page": 1, "page_size": 1, "total_pages": 2, "has_more": True},
                        "data": [
                            {
                                "slug": "claude-haiku-5-5-high",
                                "name": "Claude Haiku 5.5 (high)",
                                "model_creator": {"name": "Anthropic"},
                                "evaluations": {
                                    "artificial_analysis_intelligence_index": 30.0,
                                    "artificial_analysis_coding_index": 34.5,
                                    "artificial_analysis_agentic_index": 28.0,
                                },
                                "pricing": {"price_1m_input_tokens": 0.25, "price_1m_output_tokens": 1.25},
                                "performance_v3": {
                                    "mean_output_tokens_per_second": 145.2,
                                    "mean_time_to_first_token_seconds": 0.38,
                                    "time_per_task_seconds": 390.0,
                                },
                            }
                        ],
                    }
                else:
                    payload = {
                        "tier": "free",
                        "intelligence_index_version": 5,
                        "pagination": {"page": 2, "page_size": 1, "total_pages": 2, "has_more": False},
                        "data": [
                            {
                                "slug": "gpt-6-2-sol-medium",
                                "name": "GPT-6.2 Sol (medium)",
                                "model_creator": {"name": "OpenAI"},
                                "evaluations": {
                                    "artificial_analysis_intelligence_index": 52.0,
                                    "artificial_analysis_coding_index": 56.0,
                                    "artificial_analysis_agentic_index": 50.5,
                                },
                                "pricing": {"price_1m_input_tokens": 2.0, "price_1m_output_tokens": 10.0},
                                "performance_v3": {
                                    "mean_output_tokens_per_second": 98.4,
                                    "mean_time_to_first_token_seconds": 0.85,
                                    "time_per_task_seconds": 216.0,
                                },
                            }
                        ],
                    }

                body = json.dumps(payload).encode("utf-8")
                self.send_response(HTTPStatus.OK)
                self.send_header("Content-Type", "application/json")
                self.send_header("X-RateLimit-Limit", "100")
                self.send_header("X-RateLimit-Remaining", "99")
                self.send_header("X-RateLimit-Reset", "1795651200")
                self.send_header("Content-Length", str(len(body)))
                self.end_headers()
                self.wfile.write(body)

        self.server = ThreadingHTTPServer(("127.0.0.1", 0), Handler)
        port = self.server.server_address[1]
        self.thread = threading.Thread(target=self.server.serve_forever, daemon=True)
        self.thread.start()
        return f"http://127.0.0.1:{port}/api/v2/language/models/free"

    def stop(self) -> None:
        if self.server:
            self.server.shutdown()
            self.server.server_close()


class RefreshScriptTests(unittest.TestCase):
    def setUp(self) -> None:
        self.tmp = Path(tempfile.mkdtemp(prefix="ikea_static_cache_test_"))

    def tearDown(self) -> None:
        shutil.rmtree(self.tmp, ignore_errors=True)

    def test_resolve_api_key_from_dotenv_and_env(self) -> None:
        (self.tmp / ".env").write_text('ARTIFICIAL_ANALYSIS_API_KEY="aa_dotenv_123"\n', encoding="utf-8")
        old_env = os.environ.pop("ARTIFICIAL_ANALYSIS_API_KEY", None)
        try:
            self.assertEqual(resolve_aa_api_key(self.tmp), "aa_dotenv_123")
            os.environ["ARTIFICIAL_ANALYSIS_API_KEY"] = "aa_env_456"
            self.assertEqual(resolve_aa_api_key(self.tmp), "aa_env_456")
        finally:
            if old_env is not None:
                os.environ["ARTIFICIAL_ANALYSIS_API_KEY"] = old_env
            else:
                os.environ.pop("ARTIFICIAL_ANALYSIS_API_KEY", None)

    def test_refresh_aa_static_cache_respects_missing_key_7d_ttl_and_ratelimit(self) -> None:
        cache_path = self.tmp / "data" / "aa_benchmarks.json"
        mock = MockAAUpstream()
        endpoint = mock.start()
        try:
            with self.assertRaises(ValueError):
                refresh_aa_static_cache(cache_path, api_key=None, base_url=endpoint)

            t0 = 1_700_000_000.0
            res1 = refresh_aa_static_cache(cache_path, api_key="aa_test_key", base_url=endpoint, now_epoch=t0)
            self.assertFalse(res1["cache_hit"])
            self.assertEqual(res1["payload"]["model_count"], 2)
            self.assertEqual(mock.calls[0]["x_api_key"], "aa_test_key")
            self.assertEqual(res1["payload"]["rate_limit"]["remaining"], 99)

            written = json.loads(cache_path.read_text(encoding="utf-8"))
            self.assertEqual(written["status"], "synced")
            self.assertEqual(written["refresh_cadence"], "weekly")
            self.assertEqual(written["ttl_seconds"], AA_CACHE_TTL_SECONDS)
            self.assertEqual(written["attribution_url"], "https://artificialanalysis.ai/")
            self.assertEqual(written["models"][0]["coding_index"], 34.5)

            # Within 7-day weekly TTL -> cache hit, no upstream request
            res2 = refresh_aa_static_cache(cache_path, api_key="aa_test_key", base_url=endpoint, now_epoch=t0 + 3 * 86400)
            self.assertTrue(res2["cache_hit"])
            self.assertEqual(len(mock.calls), 2)

            # After 7 days -> cache expired, fetches live
            res3 = refresh_aa_static_cache(cache_path, api_key="aa_test_key", base_url=endpoint, now_epoch=t0 + 8 * 86400)
            self.assertFalse(res3["cache_hit"])
            self.assertEqual(len(mock.calls), 4)

            # 429 preserves cached models and records rate_limit
            mock.mode = "429"
            with self.assertRaises(RuntimeError):
                refresh_aa_static_cache(
                    cache_path,
                    api_key="aa_test_key",
                    base_url=endpoint,
                    force=True,
                    now_epoch=t0 + 8 * 86400 + 60,
                )
            preserved = json.loads(cache_path.read_text(encoding="utf-8"))
            self.assertEqual(len(preserved["models"]), 2)
            self.assertEqual(preserved["rate_limit"]["remaining"], 0)
            self.assertEqual(preserved["last_error"]["status_code"], 429)
        finally:
            mock.stop()

    def test_sync_rates_from_copilot_docs_preserves_manual_rates_by_default(self) -> None:
        rates_path = self.tmp / "data" / "rates.json"
        rates_path.parent.mkdir(parents=True, exist_ok=True)
        rates_path.write_text(
            json.dumps(
                {
                    "source": "Manual org table",
                    "models": {
                        "MAI Code 2": {"in": 50, "out": 250},
                    },
                }
            ),
            encoding="utf-8",
        )
        docs = {
            "mai-code-2": {"name": "MAI Code 2", "input": 1.0, "cached": 0.1, "output": 5.0},
            "new-model-x": {"name": "New Model X", "input": 0.25, "cached": 0.025, "output": 1.25},
        }
        summary = sync_rates_from_copilot_docs(rates_path, docs, overwrite_existing=False)
        self.assertEqual(summary, {"added": 1, "updated": 0, "total": 2})
        saved = json.loads(rates_path.read_text(encoding="utf-8"))
        # Promo manual rate preserved!
        self.assertEqual(saved["models"]["MAI Code 2"], {"in": 50, "out": 250})
        self.assertEqual(saved["models"]["New Model X"], {"in": 25, "out": 125})

        summary2 = sync_rates_from_copilot_docs(rates_path, docs, overwrite_existing=True)
        self.assertEqual(summary2, {"added": 0, "updated": 1, "total": 2})
        saved2 = json.loads(rates_path.read_text(encoding="utf-8"))
        self.assertEqual(saved2["models"]["MAI Code 2"], {"in": 100, "out": 500})

    def test_parse_rate_limit_headers(self) -> None:
        parsed = parse_rate_limit_headers(
            {"X-RateLimit-Limit": "100", "X-RateLimit-Remaining": "95", "X-RateLimit-Reset": "60"},
            now_epoch=1_700_000_000.0,
        )
        self.assertEqual(parsed["limit"], 100)
        self.assertEqual(parsed["remaining"], 95)
        self.assertEqual(parsed["reset_at"], "2023-11-14T22:14:20Z")


if __name__ == "__main__":
    unittest.main()
