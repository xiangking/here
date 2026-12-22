from __future__ import annotations

from services.t2i.t2i_adapter import OpenAIGPTImageAdapter
from services.tts.tts_adapter import OpenAITTSAdapter


def test_openai_tts_does_not_reuse_openai_key_for_third_party_host(monkeypatch):
    """base_url 指向第三方时不能把 OPENAI_API_KEY 当作 Bearer 发出去。"""
    monkeypatch.setenv("OPENAI_API_KEY", "sk-openai-should-not-leak")
    monkeypatch.delenv("SILICONFLOW_API_KEY", raising=False)
    monkeypatch.delenv("API_KEY", raising=False)

    adapter = OpenAITTSAdapter(base_url="https://api.siliconflow.cn/v1")

    assert adapter.api_key == ""
    assert adapter.base_url == "https://api.siliconflow.cn/v1"


def test_openai_tts_uses_openai_key_for_openai_host(monkeypatch):
    monkeypatch.setenv("OPENAI_API_KEY", "sk-openai")
    monkeypatch.delenv("SILICONFLOW_API_KEY", raising=False)

    adapter = OpenAITTSAdapter()

    assert adapter.api_key == "sk-openai"


def test_openai_tts_uses_matching_vendor_env_for_its_host(monkeypatch):
    monkeypatch.setenv("OPENAI_API_KEY", "sk-openai")
    monkeypatch.setenv("SILICONFLOW_API_KEY", "sk-siliconflow")

    adapter = OpenAITTSAdapter(base_url="https://api.siliconflow.cn/v1")

    assert adapter.api_key == "sk-siliconflow"


def test_openai_t2i_does_not_reuse_openai_key_for_third_party_host(monkeypatch):
    monkeypatch.setenv("OPENAI_API_KEY", "sk-openai-should-not-leak")
    monkeypatch.delenv("SILICONFLOW_API_KEY", raising=False)
    monkeypatch.delenv("API_KEY", raising=False)

    adapter = OpenAIGPTImageAdapter(api_url="https://api.siliconflow.cn/v1")

    assert adapter.api_key == ""


def test_openai_t2i_uses_openai_key_for_openai_host(monkeypatch):
    monkeypatch.setenv("OPENAI_API_KEY", "sk-openai")
    monkeypatch.delenv("SILICONFLOW_API_KEY", raising=False)

    adapter = OpenAIGPTImageAdapter(api_url="https://api.openai.com/v1")

    assert adapter.api_key == "sk-openai"
