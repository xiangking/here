from __future__ import annotations

from typing import Any

from internal_agent.context import memory_lock
from bridge import hooks
from bridge.deps import (
    DeliveryCapabilityProbe,
    MessagingConfig,
    load_storage_paths,
)


def state(self) -> dict[str, Any]:
    active_name = self.config.resolve_active_character_name()
    character = self.config.get_character_by_name(active_name)
    capabilities = {
        key: hooks.model_json(value)
        for key, value in DeliveryCapabilityProbe(self.config).probe().items()
    }
    life_plan = None
    contact_plan = None
    if character is not None:
        try:
            life_plan = self.life.ensure_daily_plan(character, allow_llm_generate=False)
            contact_plan = self.contacts.ensure_contact_plan(
                character,
                life_plan,
                agent_backend=self.agent,
                allow_llm_generate=False,
            )
        except Exception as exc:
            print(f"Plan snapshot failed: {exc}")
    return {
        "config": hooks.model_json(self.config.config),
        "active_character_name": active_name,
        "selected_backend": getattr(self.agent, "selected_backend_id", type(self.agent).__name__),
        "history": self._history(),
        "paths": hooks.model_json(self.paths.__dict__),
        "capabilities": capabilities,
        "adapter_schemas": hooks.adapter_schemas(),
        "chat_ui_theme": hooks.chat_ui_theme_snapshot(
            str(getattr(self.config.config.system_config, "chat_ui_theme_path", "") or "")
        ),
        "messaging": MessagingConfig.auto_load().to_dict(),
        "storage": hooks.model_json(load_storage_paths(self.paths.root).__dict__),
        "memory": {
            "character": self.memory.read_character_memories(active_name),
            "user": self.memory.read_user_profile(active_name),
        },
        "life_plan": hooks.model_json(life_plan.to_dict()) if life_plan else None,
        "contact_plan": hooks.model_json(contact_plan.to_dict()) if contact_plan else None,
    }


def save_config(self, payload: dict[str, Any]) -> dict[str, Any]:
    from bridge.settings import save_settings

    with self.history_lock, memory_lock:
        return save_settings(self, payload)


def set_active_character(self, name: str) -> dict[str, Any]:
    with self.history_lock:
        active = self.config.set_active_character_name(name)
        self.chat_generation += 1
        self.agent.reset_session()
    hooks.event("character", {"name": active})
    return self.state()


def update_memory(self, payload: dict[str, Any]) -> dict[str, Any]:
    name = str(payload.get("character_name") or self.config.resolve_active_character_name())
    kind = str(payload.get("kind") or "character")
    entries = [str(item).strip() for item in payload.get("entries", []) if str(item).strip()]
    with self.history_lock, memory_lock:
        expected = payload.get("expected_entries")
        read = self.memory.read_user_profile if kind == "user" else self.memory.read_character_memories
        if expected is not None and read(name) != expected:
            raise ValueError("记忆已更新，请重新打开设置后再编辑。")
        if kind == "user":
            self.memory.write_user_profile(name, entries)
        else:
            self.memory.write_character_memories(name, entries)
        return {"character": self.memory.read_character_memories(name), "user": self.memory.read_user_profile(name)}
