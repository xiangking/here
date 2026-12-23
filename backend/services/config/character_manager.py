from pathlib import Path

from infrastructure.asset_paths import (
    UnsafeSpritePrefixError,
    collect_referenced_asset_paths,
    owned_character_dir,
    referenced_inside_directory,
    remove_owned_character_dir,
    sprite_prefix_in_use,
    validate_sprite_prefix,
)
from infrastructure.paths import get_app_paths, resolve_character_asset_path
from typing import List, Optional, Tuple
from services.config.schema import Character
from services.config.config_manager import ConfigManager, SYSTEM_CHARACTER_NAME


def _characters_dir() -> Path:
    return get_app_paths().characters_dir


def _voice_dir() -> Path:
    return get_app_paths().generated_dir / "voices"


def _models_dir() -> Path:
    return get_app_paths().models_dir


class CharacterManager:
    """删除角色并保护其他角色仍在使用的文件。"""

    def __init__(self):
        """初始化 CharacterManager，获取 ConfigManager 单例。"""
        self._config_manager = ConfigManager()

    def delete_character(self, name: str, *, delete_memory: bool = False) -> Tuple[str, List[str]]:
        """
        删除角色及其相关文件。
        
        Returns:
            Tuple[str, List[str]]: (操作结果消息, 当前所有角色名称列表)
        """
        characters = self._config_manager.config.characters
        current_names = [c.name for c in characters]
        
        if not name or name == "新角色":
            return "请选择要删除的角色！", current_names
        if str(name).strip() == SYSTEM_CHARACTER_NAME:
            return "内置系统角色不能删除。", current_names
        
        character_to_delete: Optional[Character] = self._config_manager.get_character_by_name(name)
        
        if character_to_delete is None:
            return f"找不到角色: {name}", current_names

        sprite_prefix = str(character_to_delete.sprite_prefix or "").strip()
        can_remove_files = False
        if sprite_prefix and not sprite_prefix_in_use(characters, sprite_prefix, exclude_name=name):
            try:
                validate_sprite_prefix(sprite_prefix)
                for base_dir in [_characters_dir(), _voice_dir(), _models_dir()]:
                    owned_character_dir(base_dir, sprite_prefix)
                can_remove_files = True
            except UnsafeSpritePrefixError:
                can_remove_files = False

        try:
            characters.remove(character_to_delete)
        except ValueError:
            return f"找不到角色: {name}", current_names

        self._config_manager.save_characters_config()
        new_names = [c.name for c in characters]

        if can_remove_files:
            # Files reachable from a surviving character must never be removed,
            # even when the prefix itself is not shared.
            referenced = collect_referenced_asset_paths(
                characters, lambda text: resolve_character_asset_path(text, get_app_paths())
            )
            for base_dir in [_characters_dir(), _voice_dir(), _models_dir()]:
                target = owned_character_dir(base_dir, sprite_prefix)
                if referenced_inside_directory(target, referenced):
                    continue
                remove_owned_character_dir(base_dir, sprite_prefix)

        if delete_memory:
            from internal_agent.context import AgentMemoryStore

            AgentMemoryStore().delete_character(character_to_delete.memory_directory or character_to_delete.character_id)

        return f"角色 {name} 已删除！", new_names
