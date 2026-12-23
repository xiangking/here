"""Validate a settings draft before publishing it to the running backend."""
from __future__ import annotations

import os
import tempfile
from pathlib import Path

from core.delivery.messaging.config import MessagingConfig
from infrastructure.asset_paths import validate_sprite_prefix
from infrastructure.paths import load_storage_paths, storage_paths_config_path
from services.config.credentials import transform
from services.config.schema import ApiConfig, Character, SystemConfig


def _characters(current, rows):
    owners = {item.character_id: item for item in current}
    names, prefixes, ids = set(), set(), set()
    result = []
    for row in rows:
        character = Character.model_validate(row)
        owner = owners.get(character.character_id)
        if not owner or owner.character_id in ids or owner.memory_directory != character.memory_directory:
            raise ValueError("角色身份已改变，请重新打开设置。")
        ids.add(owner.character_id)
        character.name = character.name.strip()
        name = character.name.casefold()
        if not name or name in names or (owner.name == "here_system") != (character.name == "here_system"):
            raise ValueError("角色名不能为空、重复或占用系统角色名。")
        names.add(name)
        if character.sprite_prefix.strip():
            character.sprite_prefix = validate_sprite_prefix(character.sprite_prefix)
            prefix = character.sprite_prefix.casefold()
            if prefix in prefixes:
                raise ValueError("资源前缀已被其他角色使用。")
            prefixes.add(prefix)
        result.append(character)
    if ids != set(owners):
        raise ValueError("角色列表已更新，请重新打开设置。")
    return result


def _restore(path: Path, before: bytes | None):
    if before is None:
        path.unlink(missing_ok=True)
    elif not path.is_file() or path.read_bytes() != before:
        with tempfile.NamedTemporaryFile(dir=path.parent, delete=False) as f:
            f.write(before)
        os.replace(f.name, path)


def save_settings(backend, payload):
    manager = backend.config
    config = manager.config
    api = ApiConfig.model_validate(payload["api_config"]) if "api_config" in payload else config.api_config
    system = SystemConfig.model_validate(payload["system_config"]) if "system_config" in payload else config.system_config
    characters = _characters(config.characters, payload["characters"]) if "characters" in payload else config.characters
    if "characters" in payload:
        active = manager.get_character_by_name(manager.resolve_active_character_name())
        if active and system.active_character_name in ("", active.name):
            selected = next(c for c in characters if c.character_id == active.character_id)
            if selected.name != active.name:
                system = system.model_copy(update={"active_character_name": selected.name})
    storage = payload.get("storage")
    if storage and all(storage.get(k, "") == value for k, value in vars(load_storage_paths(backend.paths.root)).items()):
        storage = None
    messaging = payload.get("messaging")
    if messaging == MessagingConfig.auto_load().to_dict():
        messaging = None
    edits = payload.get("memory_edits", [])
    files = set()
    for edit in edits:
        name = edit["character_name"]
        is_user = edit["kind"] == "user"
        read = backend.memory.read_user_profile if is_user else backend.memory.read_character_memories
        if read(name) != edit["expected_entries"]:
            raise ValueError("记忆已更新，请重新打开设置后再编辑。")
        files.add(backend.memory.user_path(name) if is_user else backend.memory.character_path(name))

    api_changed = api != config.api_config
    system_changed = system != config.system_config
    characters_changed = characters != config.characters
    save_api = "api_config" in payload
    if save_api:
        files.add(manager._API_CONFIG_PATH)
    if system_changed:
        files.add(manager._SYSTEM_CONFIG_PATH)
    if characters_changed or storage:
        files.add(manager._CHARACTERS_CONFIG_PATH)
    if storage:
        files.add(storage_paths_config_path(backend.paths.root))
    messaging_path = backend.paths.config_dir / "messaging.yaml"
    if messaging is not None:
        files.add(messaging_path)
    before = {path: path.read_bytes() if path.exists() else None for path in files}
    runtime_fields = ("voice_language", "asr_provider", "asr_language", "chat_delivery_channel",
                      "proactive_contact_enabled", "active_character_name")
    restart = storage or api_changed or characters_changed or messaging is not None or any(
        getattr(system, field) != getattr(config.system_config, field) for field in runtime_fields
    )
    reloading = False
    try:
        for edit in edits:
            write = backend.memory.write_user_profile if edit["kind"] == "user" else backend.memory.write_character_memories
            write(edit["character_name"], edit["entries"])
        if save_api:
            config.api_config = api
            manager.save_api_config()
        if system_changed:
            config.system_config = system
            manager.save_system_config()
        if characters_changed:
            config.characters = characters
            manager.save_characters_config()
        if messaging is not None:
            manager._save_single_config(messaging_path, transform(messaging, encrypt=True))
        if storage:
            backend.save_storage(storage, reload=False)
        if restart:
            reloading = True
            backend.reload_runtime()
        return backend.state()
    except Exception:
        for path, data in before.items():
            _restore(path, data)
        if reloading:
            backend.reload_runtime()
        else:
            manager.reload()
        raise
