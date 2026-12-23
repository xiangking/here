"""Auto agent-backend selection tests for Provider Profiles.

When a user binds `agent_profile`, `agent_backend: auto` must not silently pick
Hermes, because Hermes ignores the profile and the binding would never apply.
"""

from __future__ import annotations

import sys
import unittest
from pathlib import Path
from unittest.mock import patch

_BACKEND_ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(_BACKEND_ROOT))

from core.agent import backend_factory  # noqa: E402


class _DummyBackend:
    def __init__(self, name: str) -> None:
        self.name = name

    @classmethod
    def from_config_manager(cls, config_manager, **kwargs):
        return cls("dummy")


class _Api:
    def __init__(self, agent_backend: str, agent_profile: str = "") -> None:
        self.agent_backend = agent_backend
        self.agent_profile = agent_profile


class _Config:
    def __init__(self, api) -> None:
        self.api_config = api


class _ConfigManager:
    def __init__(self, api) -> None:
        self.config = _Config(api)


class AutoBackendProfileTests(unittest.TestCase):
    def setUp(self) -> None:
        patchers = [
            patch.object(backend_factory, "HermesAgentBackend", _DummyBackend),
            patch.object(backend_factory, "InternalAgentBackend", _DummyBackend),
            patch.object(backend_factory, "hermes_agent_available", lambda: True),
        ]
        for patcher in patchers:
            patcher.start()
            self.addCleanup(patcher.stop)

    def test_auto_backend_prefers_internal_agent_when_agent_profile_set(self) -> None:
        """agent_profile 已绑定档案时，auto 不能悄悄选 Hermes 让档案失效。"""
        manager = _ConfigManager(_Api("auto", "siliconflow"))

        backend = backend_factory.create_agent_backend(manager)

        self.assertEqual(backend.selected_backend_id, backend_factory.INTERNAL_AGENT_BACKEND)
        self.assertEqual(backend.requested_backend_id, backend_factory.AUTO_AGENT_BACKEND)

    def test_auto_backend_still_prefers_hermes_without_agent_profile(self) -> None:
        manager = _ConfigManager(_Api("auto", ""))

        backend = backend_factory.create_agent_backend(manager)

        self.assertEqual(backend.selected_backend_id, backend_factory.HERMES_AGENT_BACKEND)

    def test_explicit_hermes_backend_ignores_agent_profile(self) -> None:
        manager = _ConfigManager(_Api("hermes-agent", "siliconflow"))

        backend = backend_factory.create_agent_backend(manager)

        self.assertEqual(backend.selected_backend_id, backend_factory.HERMES_AGENT_BACKEND)


if __name__ == "__main__":
    unittest.main()
