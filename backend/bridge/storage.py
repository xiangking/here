from __future__ import annotations

from typing import Any

from internal_agent.context import memory_lock
from infrastructure.atomic_files import rollback_files
from infrastructure.paths import storage_paths_config_path
from bridge import hooks
from bridge.deps import (
    default_character_assets_dir,
    default_character_memory_dir,
    is_strict_child,
    resolve_storage_path,
    save_storage_paths,
)


def save_storage(self, payload: dict[str, Any], *, reload: bool = True) -> dict[str, Any]:
    with self.history_lock, memory_lock:
        return _save_storage(self, payload, reload)


def _save_storage(self, payload, reload):
    old_memory = self.paths.memory_dir
    old_assets = self.paths.characters_dir
    memory_raw = str(payload.get("character_memory_dir") or "").strip()
    assets_raw = str(payload.get("character_assets_dir") or "").strip()
    new_memory = resolve_storage_path(
        memory_raw, root=self.paths.root, fallback=default_character_memory_dir(self.paths.root)
    )
    new_assets = resolve_storage_path(
        assets_raw, root=self.paths.root, fallback=default_character_assets_dir(self.paths.root)
    )
    copy_memory = bool(payload.get("copy_memory", True))
    copy_assets = bool(payload.get("copy_assets", True))
    if copy_memory and is_strict_child(new_memory, old_memory):
        raise ValueError("新的角色记忆目录不能位于旧目录内部。")
    if copy_assets and is_strict_child(new_assets, old_assets):
        raise ValueError("新的角色资产目录不能位于旧目录内部。")
    reloading = False
    try:
        with rollback_files([storage_paths_config_path(self.paths.root), self.config._CHARACTERS_CONFIG_PATH]):
            new_memory.mkdir(parents=True, exist_ok=True)
            new_assets.mkdir(parents=True, exist_ok=True)
            hooks.migrate_storage_locations(
                old_memory_dir=old_memory,
                old_assets_dir=old_assets,
                new_memory_dir=new_memory,
                new_assets_dir=new_assets,
                config_manager=self.config,
                copy_memory=copy_memory,
                copy_assets=copy_assets,
            )
            value = save_storage_paths(
                character_memory_dir=memory_raw,
                character_assets_dir=assets_raw,
                root=self.paths.root,
            )
            if reload:
                reloading = True
                self.reload_runtime()
            return hooks.model_json(value.__dict__)
    except Exception:
        if reloading:
            self.reload_runtime()
        else:
            self.config.reload()
        raise
