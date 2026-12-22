from __future__ import annotations

import pytest

from core.agent import backend_factory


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


@pytest.fixture
def hermes_backend(monkeypatch):
    monkeypatch.setattr(backend_factory, "HermesAgentBackend", _DummyBackend)
    monkeypatch.setattr(backend_factory, "InternalAgentBackend", _DummyBackend)
    monkeypatch.setattr(backend_factory, "hermes_agent_available", lambda: True)
    monkeypatch.setattr(
        backend_factory,
        "create_agent_backend_debug",
        lambda *a, **k: None,
        raising=False,
    )


def test_auto_backend_prefers_internal_agent_when_agent_profile_set(hermes_backend):
    """agent_profile 已绑定档案时，auto 不能悄悄选 Hermes 让档案失效。"""
    manager = _ConfigManager(_Api("auto", "siliconflow"))

    backend = backend_factory.create_agent_backend(manager)

    assert backend.selected_backend_id == backend_factory.INTERNAL_AGENT_BACKEND
    assert backend.requested_backend_id == backend_factory.AUTO_AGENT_BACKEND


def test_auto_backend_still_prefers_hermes_without_agent_profile(hermes_backend):
    manager = _ConfigManager(_Api("auto", ""))

    backend = backend_factory.create_agent_backend(manager)

    assert backend.selected_backend_id == backend_factory.HERMES_AGENT_BACKEND


def test_explicit_hermes_backend_ignores_agent_profile(hermes_backend):
    manager = _ConfigManager(_Api("hermes-agent", "siliconflow"))

    backend = backend_factory.create_agent_backend(manager)

    assert backend.selected_backend_id == backend_factory.HERMES_AGENT_BACKEND
