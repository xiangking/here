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

def test_agent_profile_overrides_default_openai_url_as_a_pair(tmp_path, monkeypatch):
    """agent_profile 的 base_url 与 key 必须同时生效。

    默认 api.yaml / schema 里 internal_agent_base_url 就是 OpenAI 地址，
    旧实现只在「显式字段为空」时才用档案 URL，结果档案 key 会被配到 OpenAI 端点。
    """
    manager = _boot_manager(
        tmp_path,
        monkeypatch,
        {
            "internal_agent_base_url": "https://api.openai.com/v1",
            "internal_agent_api_key": "",
            "agent_profile": "siliconflow",
            "provider_profiles": {
                "siliconflow": {
                    "base_url": "https://api.siliconflow.cn/v1",
                    "api_key": "sk-siliconflow",
                }
            },
        },
    )

    cfg = manager.get_internal_agent_config()

    assert cfg["base_url"] == "https://api.siliconflow.cn/v1"
    assert cfg["api_key"] == "sk-siliconflow"


def test_agent_profile_without_key_never_mixes_sources(tmp_path, monkeypatch):
    """档案只有 URL 没有 key 时，不能返回「第三方 URL + 空 key」让下游回退到 OpenAI 密钥。"""
    monkeypatch.setenv("OPENAI_API_KEY", "sk-openai-should-not-leak")
    monkeypatch.delenv("SILICONFLOW_API_KEY", raising=False)
    manager = _boot_manager(
        tmp_path,
        monkeypatch,
        {
            "internal_agent_base_url": "https://api.openai.com/v1",
            "agent_profile": "siliconflow",
            "provider_profiles": {
                "siliconflow": {"base_url": "https://api.siliconflow.cn/v1", "api_key": ""}
            },
        },
    )

    cfg = manager.get_internal_agent_config()

    assert cfg["base_url"] == "https://api.openai.com/v1"
    assert cfg["api_key"] == ""


def test_tts_profile_only_injected_into_openai_tts(tmp_path, monkeypatch):
    """共享档案凭据不能注入到 ElevenLabs 等其它厂商适配器。"""
    manager = _boot_manager(
        tmp_path,
        monkeypatch,
        {
            "tts_profile": "siliconflow",
            "provider_profiles": {
                "siliconflow": {
                    "base_url": "https://api.siliconflow.cn/v1",
                    "api_key": "sk-siliconflow",
                }
            },
        },
    )

    other = manager.merged_tts_factory_kwargs("elevenlabs", {})
    assert "base_url" not in other
    assert "api_key" not in other

    openai_like = manager.merged_tts_factory_kwargs("openai-tts", {})
    assert openai_like["base_url"] == "https://api.siliconflow.cn/v1"
    assert openai_like["api_key"] == "sk-siliconflow"


def test_empty_extra_values_do_not_override_profile(tmp_path, monkeypatch):
    """extra_configs 里的空串占位不能把已注入的档案值覆盖成空。"""
    manager = _boot_manager(
        tmp_path,
        monkeypatch,
        {
            "tts_profile": "siliconflow",
            "tts_extra_configs": {
                "openai-tts": {"base_url": "", "api_key": "", "voice": "FunAudioLLM/x"}
            },
            "provider_profiles": {
                "siliconflow": {
                    "base_url": "https://api.siliconflow.cn/v1",
                    "api_key": "sk-siliconflow",
                }
            },
        },
    )

    kwargs = manager.merged_tts_factory_kwargs("openai-tts", {})

    assert kwargs["base_url"] == "https://api.siliconflow.cn/v1"
    assert kwargs["api_key"] == "sk-siliconflow"
    # 非空的普通配置仍然生效
    assert kwargs["voice"] == "FunAudioLLM/x"


def test_t2i_profile_only_injected_into_openai_gpt_image(tmp_path, monkeypatch):
    manager = _boot_manager(
        tmp_path,
        monkeypatch,
        {
            "t2i_profile": "siliconflow",
            "provider_profiles": {
                "siliconflow": {
                    "base_url": "https://api.siliconflow.cn/v1",
                    "api_key": "sk-siliconflow",
                }
            },
        },
    )

    other = manager.merged_t2i_factory_kwargs("image-api", {})
    assert "api_url" not in other
    assert "api_key" not in other

    injected = manager.merged_t2i_factory_kwargs("openai-gpt-image", {})
    assert injected["api_url"] == "https://api.siliconflow.cn/v1"
    assert injected["api_key"] == "sk-siliconflow"

