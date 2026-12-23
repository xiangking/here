"""Adapter-level API key isolation tests.

Guards the rule that a shared OPENAI_API_KEY is only sent to hosts that actually
belong to OpenAI, never to a third-party OpenAI-compatible endpoint.
"""

from __future__ import annotations

import os
import sys
import unittest
from pathlib import Path
from unittest.mock import patch

_BACKEND_ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(_BACKEND_ROOT))

from services.t2i.t2i_adapter import OpenAIGPTImageAdapter  # noqa: E402
from services.tts.tts_adapter import OpenAITTSAdapter  # noqa: E402


class _EnvCase(unittest.TestCase):
    def _env(self, **values: str | None) -> None:
        patcher = patch.dict(
            os.environ,
            {key: value for key, value in values.items() if value is not None},
            clear=False,
        )
        patcher.start()
        self.addCleanup(patcher.stop)
        for key, value in values.items():
            if value is None:
                os.environ.pop(key, None)


class OpenAITTSKeyIsolationTests(_EnvCase):
    def test_openai_tts_does_not_reuse_openai_key_for_third_party_host(self) -> None:
        """base_url 指向第三方时不能把 OPENAI_API_KEY 当作 Bearer 发出去。"""
        self._env(OPENAI_API_KEY="sk-openai-should-not-leak", SILICONFLOW_API_KEY=None, API_KEY=None)

        adapter = OpenAITTSAdapter(base_url="https://api.siliconflow.cn/v1")

        self.assertEqual(adapter.api_key, "")
        self.assertEqual(adapter.base_url, "https://api.siliconflow.cn/v1")

    def test_openai_tts_uses_openai_key_for_openai_host(self) -> None:
        self._env(OPENAI_API_KEY="sk-openai", SILICONFLOW_API_KEY=None)

        adapter = OpenAITTSAdapter()

        self.assertEqual(adapter.api_key, "sk-openai")

    def test_openai_tts_uses_matching_vendor_env_for_its_host(self) -> None:
        self._env(OPENAI_API_KEY="sk-openai", SILICONFLOW_API_KEY="sk-siliconflow")

        adapter = OpenAITTSAdapter(base_url="https://api.siliconflow.cn/v1")

        self.assertEqual(adapter.api_key, "sk-siliconflow")


class OpenAIImageKeyIsolationTests(_EnvCase):
    def test_openai_t2i_does_not_reuse_openai_key_for_third_party_host(self) -> None:
        self._env(OPENAI_API_KEY="sk-openai-should-not-leak", SILICONFLOW_API_KEY=None, API_KEY=None)

        adapter = OpenAIGPTImageAdapter(api_url="https://api.siliconflow.cn/v1")

        self.assertEqual(adapter.api_key, "")

    def test_openai_t2i_uses_openai_key_for_openai_host(self) -> None:
        self._env(OPENAI_API_KEY="sk-openai", SILICONFLOW_API_KEY=None)

        adapter = OpenAIGPTImageAdapter(api_url="https://api.openai.com/v1")

        self.assertEqual(adapter.api_key, "sk-openai")


if __name__ == "__main__":
    unittest.main()
