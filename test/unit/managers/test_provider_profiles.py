from __future__ import annotations

from pathlib import Path

import yaml

from services.config.config_manager import ConfigManager

REPO_ROOT = Path(__file__).resolve().parents[3]
DEFAULT_API_YAML = REPO_ROOT / "defaults" / "config" / "api.yaml"


def _boot_manager(tmp_path, monkeypatch, api_config: dict) -> ConfigManager:
    app_home = tmp_path / "here-home"
    cfg = app_home / "config"
    cfg.mkdir(parents=True)
    (cfg / "api.yaml").write_text(
        yaml.safe_dump(api_config, allow_unicode=True, sort_keys=False),
        encoding="utf-8",
    )
    (cfg / "background.yaml").write_text("[]\n", encoding="utf-8")
    (cfg / "system_config.yaml").write_text("{}\n", encoding="utf-8")
    (cfg / "characters.yaml").write_text("[]\n", encoding="utf-8")
    monkeypatch.setenv("HERE_APP_HOME", str(app_home))
    ConfigManager._instance = None
    ConfigManager._config = None
    return ConfigManager()


def test_profile_reads_api_key_from_api_key_env(tmp_path, monkeypatch):
    monkeypatch.setenv("MY_VENDOR_API_KEY", "key-from-env")
    manager = _boot_manager(
        tmp_path,
        monkeypatch,
        {
            "provider_profiles": {
                "my-vendor": {
                    "base_url": "https://vendor.example.com/v1",
                    "api_key": "",
                    "api_key_env": "MY_VENDOR_API_KEY",
                }
            }
        },
    )

    resolved = manager.resolve_provider_profile("my-vendor")

    assert resolved == {
        "base_url": "https://vendor.example.com/v1",
        "api_key": "key-from-env",
    }


def test_profile_prefers_inline_api_key_over_env(tmp_path, monkeypatch):
    monkeypatch.setenv("MY_VENDOR_API_KEY", "key-from-env")
    manager = _boot_manager(
        tmp_path,
        monkeypatch,
        {
            "provider_profiles": {
                "my-vendor": {
                    "base_url": "https://vendor.example.com/v1",
                    "api_key": "inline-key",
                    "api_key_env": "MY_VENDOR_API_KEY",
                }
            }
        },
    )

    assert manager.resolve_provider_profile("my-vendor")["api_key"] == "inline-key"


def test_non_openai_profile_does_not_use_openai_api_key(tmp_path, monkeypatch):
    """非 OpenAI 档案绝不能回退到 OPENAI_API_KEY，否则密钥会被发往第三方端点。"""
    monkeypatch.setenv("OPENAI_API_KEY", "sk-openai-should-not-leak")
    monkeypatch.delenv("SILICONFLOW_API_KEY", raising=False)
    manager = _boot_manager(
        tmp_path,
        monkeypatch,
        {
            "provider_profiles": {
                "siliconflow": {
                    "base_url": "https://api.siliconflow.cn/v1",
                    "api_key": "",
                    "api_key_env": "SILICONFLOW_API_KEY",
                }
            }
        },
    )

    resolved = manager.resolve_provider_profile("siliconflow")

    assert resolved["base_url"] == "https://api.siliconflow.cn/v1"
    assert resolved["api_key"] == ""


def test_openai_profile_still_reads_openai_api_key_via_guessed_env(tmp_path, monkeypatch):
    """显式指向 openai 的档案仍应通过档案名猜到的 OPENAI_API_KEY 取到 key。"""
    monkeypatch.setenv("OPENAI_API_KEY", "sk-real-openai")
    manager = _boot_manager(
        tmp_path,
        monkeypatch,
        {
            "provider_profiles": {
                "openai": {"base_url": "https://api.openai.com/v1", "api_key": ""}
            }
        },
    )

    assert manager.resolve_provider_profile("openai")["api_key"] == "sk-real-openai"


def test_unknown_profile_returns_empty_mapping(tmp_path, monkeypatch):
    manager = _boot_manager(tmp_path, monkeypatch, {"provider_profiles": {}})

    assert manager.resolve_provider_profile("missing") == {}
    assert manager.resolve_provider_profile("") == {}


def test_default_api_yaml_keeps_out_of_the_box_defaults():
    """默认配置必须保持无需任何 key 的既有行为，SiliconFlow 只能作为可选档案。"""
    data = yaml.safe_load(DEFAULT_API_YAML.read_text(encoding="utf-8"))

    assert data["agent_backend"] == "auto"
    assert data["internal_agent_provider"] == "openai"
    assert data["tts_provider"] == "edge-tts"
    assert data["t2i_provider"] == "image-api"
    assert data["agent_profile"] == ""
    assert data["tts_profile"] == ""
    assert data["t2i_profile"] == ""
    # 档案定义本身保留，供用户显式引用
    assert data["provider_profiles"]["siliconflow"]["base_url"].startswith(
        "https://api.siliconflow.cn"
    )


def test_saved_profiles_resolve_in_same_process_without_reload(tmp_path, monkeypatch):
    monkeypatch.delenv("SILICONFLOW_API_KEY", raising=False)
    manager = _boot_manager(tmp_path, monkeypatch, {})

    manager.save_api_config_new(
        is_streaming=True,
        tts_provider="edge-tts",
        t2i_provider="image-api",
        t2i_url="http://127.0.0.1:7860/v1/images/generations",
        max_iterations=90,
        enabled_toolsets=["memory"],
        disabled_toolsets=[],
        reasoning_config={},
        max_tokens=None,
        provider_profiles={
            "siliconflow": {
                "base_url": "https://api.siliconflow.cn/v1",
                "api_key": "sk-inline",
                "api_key_env": "SILICONFLOW_API_KEY",
            }
        },
        agent_profile="siliconflow",
    )

    # 不重新加载，直接在同一进程解析
    assert manager.resolve_provider_profile("siliconflow") == {
        "base_url": "https://api.siliconflow.cn/v1",
        "api_key": "sk-inline",
    }


def test_save_drops_profile_missing_base_url(tmp_path, monkeypatch):
    """缺 base_url 的档案不应以原始 dict 形式进入内存配置。"""
    manager = _boot_manager(tmp_path, monkeypatch, {})

    manager.save_api_config_new(
        is_streaming=True,
        tts_provider="edge-tts",
        t2i_provider="image-api",
        t2i_url="",
        max_iterations=90,
        enabled_toolsets=[],
        disabled_toolsets=[],
        reasoning_config={},
        max_tokens=None,
        provider_profiles={
            "broken": {"api_key": "sk-x"},
            "good": {"base_url": "https://good.example.com/v1", "api_key": "sk-y"},
        },
    )

    assert manager.resolve_provider_profile("broken") == {}
    assert manager.resolve_provider_profile("good") == {
        "base_url": "https://good.example.com/v1",
        "api_key": "sk-y",
    }
