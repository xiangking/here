"""Storage migration helpers shared by desktop frontends."""

from __future__ import annotations

import shutil
import sqlite3
from contextlib import closing
from pathlib import Path
from typing import Any


PATH_FIELDS = (
    "path",
    "voice_path",
    "spritesheet_path",
    "visual_reference_image",
)


def migrate_storage_locations(
    *,
    old_memory_dir: str | Path,
    old_assets_dir: str | Path,
    new_memory_dir: str | Path,
    new_assets_dir: str | Path,
    config_manager: Any,
    copy_memory: bool = True,
    copy_assets: bool = True,
) -> bool:
    """Copy selected data and rewrite paths rooted in the old asset folder."""
    pairs = []
    for old, new, enabled in (
        (old_memory_dir, new_memory_dir, copy_memory),
        (old_assets_dir, new_assets_dir, copy_assets),
    ):
        source, target = Path(old).resolve(), Path(new).resolve()
        if enabled and source != target:
            pairs.append((source, target))

    # Check both destinations before writing anything. Never merge two profiles.
    for source, target in pairs:
        if any(target == other or is_strict_child(target, other)
               for other in (Path(old_memory_dir).resolve(), Path(old_assets_dir).resolve())):
            raise ValueError("迁移目标不能位于原记忆或素材目录内。")
        if target.exists() and any(target.iterdir()):
            raise ValueError(f"复制目标必须是空目录，已有数据未变更：{target}")
    memory, assets = Path(new_memory_dir).resolve(), Path(new_assets_dir).resolve()
    if pairs and (memory == assets or memory in assets.parents or assets in memory.parents):
        raise ValueError("记忆和素材需要分别使用独立目录。")

    created = []
    try:
        for source, target in pairs:
            target.mkdir(parents=True, exist_ok=True)
            if not source.exists():
                continue
            for item in source.iterdir():
                if item.name in {"state.db-journal", "state.db-shm", "state.db-wal"}:
                    continue
                destination = target / item.name
                if item.is_dir():
                    destination.mkdir()
                    created.append(destination)
                    shutil.copytree(item, destination, dirs_exist_ok=True)
                elif item.is_file():
                    destination.touch(exist_ok=False)
                    created.append(destination)
                    if item.name == "state.db":
                        with closing(sqlite3.connect(item.as_uri() + "?mode=ro", uri=True)) as src, \
                                closing(sqlite3.connect(destination)) as dst:
                            src.backup(dst)
                    else:
                        shutil.copy2(item, destination)
        return copy_assets and rewrite_character_asset_paths(
            old_assets_dir, new_assets_dir, config_manager=config_manager,
        )
    except Exception:
        for path in reversed(created):
            if path.is_dir():
                shutil.rmtree(path)
            else:
                path.unlink(missing_ok=True)
        raise


def rewrite_character_asset_paths(
    old_assets_dir: str | Path,
    new_assets_dir: str | Path,
    *,
    config_manager: Any,
) -> bool:
    old_root = Path(old_assets_dir).expanduser()
    new_root = Path(new_assets_dir).expanduser()
    if old_root == new_root:
        return False
    changed = False
    for character in list(config_manager.config.characters or []):
        replacement = replace_prefixed_path(
            getattr(character, "visual_reference_image", ""), old_root, new_root
        )
        if replacement is not None:
            character.visual_reference_image = replacement
            changed = True
        for sprite in list(getattr(character, "sprites", []) or []):
            if rewrite_sprite_paths(sprite, old_root, new_root):
                changed = True
    if changed:
        config_manager.save_characters_config()
    return changed


def rewrite_sprite_paths(sprite: Any, old_root: Path, new_root: Path) -> bool:
    changed = False
    for field in PATH_FIELDS:
        replacement = replace_prefixed_path(sprite_get(sprite, field), old_root, new_root)
        if replacement is not None:
            sprite_set(sprite, field, replacement)
            changed = True
    frames = sprite_get(sprite, "frames")
    if isinstance(frames, list):
        rewritten = [replace_prefixed_path(frame, old_root, new_root) or frame for frame in frames]
        if rewritten != frames:
            sprite_set(sprite, "frames", rewritten)
            changed = True
    return changed


def sprite_get(sprite: Any, field: str) -> Any:
    return sprite.get(field) if isinstance(sprite, dict) else getattr(sprite, field, None)


def sprite_set(sprite: Any, field: str, value: Any) -> None:
    if isinstance(sprite, dict):
        sprite[field] = value
    elif hasattr(sprite, field):
        setattr(sprite, field, value)


def replace_prefixed_path(value: Any, old_root: Path, new_root: Path) -> str | None:
    text = str(value or "").strip()
    if not text or text.lower().startswith(("http://", "https://", "data:")):
        return None
    path = Path(text).expanduser()
    try:
        relative = path.relative_to(old_root)
    except ValueError:
        # The stored path and the old root may differ in spelling (for example
        # ``/var`` vs ``/private/var`` on macOS). Fall back to a resolved match
        # so the relocated data is still found under the new root.
        try:
            resolved_root = Path(old_root).expanduser().resolve(strict=False)
            relative = path.resolve(strict=False).relative_to(resolved_root)
        except (OSError, ValueError):
            return None
    return (new_root / relative).as_posix()


def is_strict_child(path: Path, parent: Path) -> bool:
    resolved = path.expanduser().resolve(strict=False)
    resolved_parent = parent.expanduser().resolve(strict=False)
    if resolved == resolved_parent:
        return False
    try:
        resolved.relative_to(resolved_parent)
    except ValueError:
        return False
    return True
