"""Provider Profile resolution tests.

``npm run backend:test`` runs `python -m unittest discover -s backend/tests`, so
these are unittest cases (they started life as pytest functions in the removed
`test/` tree).
"""

from __future__ import annotations

import os
import sys
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

import yaml

_BACKEND_ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(_BACKEND_ROOT))

from services.config.schema import ApiConfig
from services.config.config_manager import ConfigManager  # noqa: E402

DEFAULT_API_YAML = _BACKEND_ROOT / "defaults" / "config" / "api.yaml"


class ProviderProfileTests(unittest.TestCase):
    def setUp(self) -> None:
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.tmp_root = Path(tmp.name)
        self._reset_singleton()
        self.addCleanup(self._reset_singleton)

    @staticmethod
    def _reset_singleton() -> None:
        ConfigManager._instance = None

    def _env(self, **values: str | None) -> None:
        """Set (str) or remove (None) environment variables for this test only."""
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

    def _boot_manager(self, api_config: dict) -> ConfigManager:
        app_home = self.tmp_root / "here-home"
        cfg = app_home / "config"
        cfg.mkdir(parents=True, exist_ok=True)
        (cfg / "api.yaml").write_text(
            yaml.safe_dump(api_config, allow_unicode=True, sort_keys=False),
            encoding="utf-8",
        )
        (cfg / "background.yaml").write_text("[]\n", encoding="utf-8")
        (cfg / "system_config.yaml").write_text("{}\n", encoding="utf-8")
        (cfg / "characters.yaml").write_text("[]\n", encoding="utf-8")
        self._env(HERE_APP_HOME=str(app_home))
        self._reset_singleton()
        return ConfigManager()

    def test_profile_reads_api_key_from_api_key_env(self) -> None:
        self._env(MY_VENDOR_API_KEY="key-from-env")
        manager = self._boot_manager(
            {
                "provider_profiles": {
                    "my-vendor": {
                        "base_url": "https://vendor.example.com/v1",
                        "api_key": "",
                        "api_key_env": "MY_VENDOR_API_KEY",
                    }
                }
            }
        )

        resolved = manager.resolve_provider_profile("my-vendor")

        self.assertEqual(
            resolved,
            {"base_url": "https://vendor.example.com/v1", "api_key": "key-from-env"},
        )

    def test_profile_prefers_inline_api_key_over_env(self) -> None:
        self._env(MY_VENDOR_API_KEY="key-from-env")
        manager = self._boot_manager(
            {
                "provider_profiles": {
                    "my-vendor": {
                        "base_url": "https://vendor.example.com/v1",
                        "api_key": "inline-key",
                        "api_key_env": "MY_VENDOR_API_KEY",
                    }
                }
            }
        )

        self.assertEqual(
            manager.resolve_provider_profile("my-vendor")["api_key"], "inline-key"
        )

    def test_non_openai_profile_does_not_use_openai_api_key(self) -> None:
        """非 OpenAI 档案绝不能回退到 OPENAI_API_KEY，否则密钥会被发往第三方端点。"""
        self._env(OPENAI_API_KEY="sk-openai-should-not-leak", SILICONFLOW_API_KEY=None)
        manager = self._boot_manager(
            {
                "provider_profiles": {
                    "siliconflow": {
                        "base_url": "https://api.siliconflow.cn/v1",
                        "api_key": "",
                        "api_key_env": "SILICONFLOW_API_KEY",
                    }
                }
            }
        )

        resolved = manager.resolve_provider_profile("siliconflow")

        self.assertEqual(resolved["base_url"], "https://api.siliconflow.cn/v1")
        self.assertEqual(resolved["api_key"], "")

    def test_openai_profile_still_reads_openai_api_key_via_guessed_env(self) -> None:
        """显式指向 openai 的档案仍应通过档案名猜到的 OPENAI_API_KEY 取到 key。"""
        self._env(OPENAI_API_KEY="sk-real-openai")
        manager = self._boot_manager(
            {
                "provider_profiles": {
                    "openai": {"base_url": "https://api.openai.com/v1", "api_key": ""}
                }
            }
        )

        self.assertEqual(
            manager.resolve_provider_profile("openai")["api_key"], "sk-real-openai"
        )

    def test_unknown_profile_returns_empty_mapping(self) -> None:
        manager = self._boot_manager({"provider_profiles": {}})

        self.assertEqual(manager.resolve_provider_profile("missing"), {})
        self.assertEqual(manager.resolve_provider_profile(""), {})

    def test_default_api_yaml_keeps_out_of_the_box_defaults(self) -> None:
        """默认配置必须保持无需任何 key 的既有行为，SiliconFlow 只能作为可选档案。"""
        data = yaml.safe_load(DEFAULT_API_YAML.read_text(encoding="utf-8"))

        self.assertEqual(data["agent_backend"], "auto")
        self.assertEqual(data["internal_agent_provider"], "openai")
        self.assertEqual(data["tts_provider"], "edge-tts")
        self.assertEqual(data["t2i_provider"], "image-api")
        self.assertEqual(data["agent_profile"], "")
        self.assertEqual(data["tts_profile"], "")
        self.assertEqual(data["t2i_profile"], "")
        # 档案定义本身保留，供用户显式引用
        self.assertTrue(
            data["provider_profiles"]["siliconflow"]["base_url"].startswith(
                "https://api.siliconflow.cn"
            )
        )

    def test_desktop_secrets_roundtrip_without_plaintext(self):
        from services.config import credentials
        from core.delivery.messaging.wechat_openclaw import state
        from core.delivery.messaging.wechat_openclaw.models import WeChatAccount
        self._env(HERE_WECHAT_STATE_DIR=str(self.tmp_root / "wechat"))
        manager = self._boot_manager({})
        with patch.object(credentials, "_desktop", True), patch.object(credentials, "_cipher", None):
            credentials.initialize(credentials.Fernet.generate_key().decode())
            manager.config.api_config = ApiConfig(
                provider_profiles={"test": {"base_url": "https://example.org/v1", "api_key": "test-profile-secret"}},
                agent_profile="test", realtime_api_key="test-realtime-secret",
            )
            manager.save_api_config()
            state.replace_accounts(WeChatAccount("bot", "test-account-secret"))
            state.set_context_token("bot", "user", "test-context-secret")
            for file in [manager._API_CONFIG_PATH, state.account_path("bot"), state.context_tokens_path("bot")]:
                self.assertNotIn("-secret", file.read_text())
                self.assertIn("here:encrypted:v1:", file.read_text())
            manager.reload()
            self.assertEqual(manager.get_internal_agent_config()["api_key"], "test-profile-secret")
            self.assertEqual(manager.config.api_config.realtime_api_key, "test-realtime-secret")
            self.assertEqual(state.load_account().token, "test-account-secret")
            self.assertEqual(state.get_context_token("bot", "user"), "test-context-secret")
            credentials.initialize("")
            with self.assertRaises(ValueError):
                state.replace_accounts(WeChatAccount("other", "test-new-secret"))
            self.assertEqual(state.list_account_ids(), ["bot"])

    def test_saved_profiles_resolve_in_same_process_without_reload(self) -> None:
        self._env(SILICONFLOW_API_KEY=None)
        manager = self._boot_manager({})

        manager.config.api_config = ApiConfig(
            provider_profiles={"siliconflow": {
                "base_url": "https://api.siliconflow.cn/v1", "api_key": "sk-inline",
            }},
            agent_profile="siliconflow",
        )
        manager.save_api_config()

        # 不重新加载，直接在同一进程解析
        self.assertEqual(
            manager.resolve_provider_profile("siliconflow"),
            {"base_url": "https://api.siliconflow.cn/v1", "api_key": "sk-inline"},
        )

    def test_invalid_profile_does_not_replace_saved_config(self) -> None:
        from bridge.settings import save_settings
        from types import SimpleNamespace
        manager = self._boot_manager({"internal_agent_model": "original"})
        before = manager._API_CONFIG_PATH.read_bytes()
        with self.assertRaisesRegex(ValueError, "base_url"):
            save_settings(SimpleNamespace(config=manager), {
                "api_config": {"provider_profiles": {"broken": {"api_key": "sk-x"}}},
            })
        self.assertEqual(manager._API_CONFIG_PATH.read_bytes(), before)
        self.assertEqual(manager.config.api_config.internal_agent_model, "original")

    def test_agent_profile_overrides_default_openai_url_as_a_pair(self) -> None:
        """agent_profile 的 base_url 与 key 必须同时生效。

        默认 api.yaml / schema 里 internal_agent_base_url 就是 OpenAI 地址，
        旧实现只在「显式字段为空」时才用档案 URL，结果档案 key 会被配到 OpenAI 端点。
        """
        manager = self._boot_manager(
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
            }
        )

        cfg = manager.get_internal_agent_config()

        self.assertEqual(cfg["base_url"], "https://api.siliconflow.cn/v1")
        self.assertEqual(cfg["api_key"], "sk-siliconflow")

    def test_agent_profile_without_key_never_mixes_sources(self) -> None:
        """档案只有 URL 没有 key 时，不能返回「第三方 URL + 空 key」让下游回退到 OpenAI 密钥。"""
        self._env(OPENAI_API_KEY="sk-openai-should-not-leak", SILICONFLOW_API_KEY=None)
        manager = self._boot_manager(
            {
                "internal_agent_base_url": "https://api.openai.com/v1",
                "agent_profile": "siliconflow",
                "provider_profiles": {
                    "siliconflow": {
                        "base_url": "https://api.siliconflow.cn/v1",
                        "api_key": "",
                    }
                },
            }
        )

        cfg = manager.get_internal_agent_config()

        self.assertEqual(cfg["base_url"], "https://api.openai.com/v1")
        self.assertEqual(cfg["api_key"], "")

    def test_profile_pair_replaces_adapter_defaults_and_stale_keys(self) -> None:
        url = "https://api.siliconflow.cn/v1"
        manager = self._boot_manager({
            "provider_profiles": {"sf": {"base_url": url, "api_key": "sf-key"}},
            "tts_profile": "sf", "t2i_profile": "sf",
        })
        for kind, provider, field, resolve in (
            ("tts", "openai-tts", "base_url", manager.merged_tts_factory_kwargs),
            ("t2i", "openai-gpt-image", "api_url", manager.merged_t2i_factory_kwargs),
        ):
            for values in ({field: "https://api.openai.com/v1", "api_key": ""}, {"api_key": "old"}):
                with self.subTest(kind=kind, values=values):
                    getattr(manager.config.api_config, kind + "_extra_configs")[provider] = values
                    kwargs = resolve(provider, {})
                    self.assertEqual((kwargs[field], kwargs["api_key"]), (url, "sf-key"))

    def test_incomplete_profile_leaves_service_pair_intact(self) -> None:
        self._env(SF_API_KEY=None)
        manager = self._boot_manager({
            "provider_profiles": {"sf": {"base_url": "https://api.siliconflow.cn/v1"}},
            "tts_profile": "sf", "t2i_profile": "sf",
        })
        for provider, field, resolve in (
            ("openai-tts", "base_url", manager.merged_tts_factory_kwargs),
            ("openai-gpt-image", "api_url", manager.merged_t2i_factory_kwargs),
        ):
            self.assertEqual(resolve(provider, {"api_key": "local"}), {"api_key": "local"})
            self.assertNotIn(field, resolve(provider, {}))

    def test_vendor_variable_cannot_be_redirected_by_profile_name_or_env(self) -> None:
        self._env(OPENAI_API_KEY="openai", SILICONFLOW_API_KEY="sf", PRIVATE_PROXY_API_KEY=None)
        manager = self._boot_manager({"provider_profiles": {
            "openai": {"base_url": "https://other.example.org/v1"},
            "private-proxy": {"base_url": "https://other.example.org/v1", "api_key_env": "SILICONFLOW_API_KEY"},
        }})
        for name in ("openai", "private-proxy"):
            self.assertEqual(manager.resolve_provider_profile(name)["api_key"], "")

    def test_tts_profile_only_injected_into_openai_tts(self) -> None:
        """共享档案凭据不能注入到 ElevenLabs 等其它厂商适配器。"""
        manager = self._boot_manager(
            {
                "tts_profile": "siliconflow",
                "provider_profiles": {
                    "siliconflow": {
                        "base_url": "https://api.siliconflow.cn/v1",
                        "api_key": "sk-siliconflow",
                    }
                },
            }
        )

        other = manager.merged_tts_factory_kwargs("elevenlabs", {})
        self.assertNotIn("base_url", other)
        self.assertNotIn("api_key", other)

        openai_like = manager.merged_tts_factory_kwargs("openai-tts", {})
        self.assertEqual(openai_like["base_url"], "https://api.siliconflow.cn/v1")
        self.assertEqual(openai_like["api_key"], "sk-siliconflow")

    def test_empty_extra_values_do_not_override_profile(self) -> None:
        """extra_configs 里的空串占位不能把已注入的档案值覆盖成空。"""
        manager = self._boot_manager(
            {
                "tts_profile": "siliconflow",
                "tts_extra_configs": {
                    "openai-tts": {
                        "base_url": "",
                        "api_key": "",
                        "voice": "FunAudioLLM/x",
                    }
                },
                "provider_profiles": {
                    "siliconflow": {
                        "base_url": "https://api.siliconflow.cn/v1",
                        "api_key": "sk-siliconflow",
                    }
                },
            }
        )

        kwargs = manager.merged_tts_factory_kwargs("openai-tts", {})

        self.assertEqual(kwargs["base_url"], "https://api.siliconflow.cn/v1")
        self.assertEqual(kwargs["api_key"], "sk-siliconflow")
        # 非空的普通配置仍然生效
        self.assertEqual(kwargs["voice"], "FunAudioLLM/x")

    def test_t2i_profile_applies_to_both_openai_protocols(self) -> None:
        manager = self._boot_manager(
            {
                "t2i_profile": "siliconflow",
                "provider_profiles": {
                    "siliconflow": {
                        "base_url": "https://api.siliconflow.cn/v1",
                        "api_key": "sk-siliconflow",
                    }
                },
            }
        )

        other = manager.merged_t2i_factory_kwargs("image-api", {})
        self.assertNotIn("api_url", other)
        self.assertNotIn("api_key", other)

        for provider in ("openai-gpt-image", "openai-responses-image"):
            injected = manager.merged_t2i_factory_kwargs(provider, {})
            self.assertEqual(injected["api_url"], "https://api.siliconflow.cn/v1")
            self.assertEqual(injected["api_key"], "sk-siliconflow")


if __name__ == "__main__":
    unittest.main()
