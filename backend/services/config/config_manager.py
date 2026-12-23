from __future__ import annotations

import yaml
import unicodedata
from collections import Counter
from uuid import NAMESPACE_URL, uuid5
from internal_agent.context import memory_slug
from pathlib import Path

from infrastructure.paths import get_app_paths, seed_defaults
from typing import Dict, Any, List, Optional, Union
from pydantic import ValidationError
from services.config.credentials import transform
from services.config.schema import AppConfig, Character, ApiConfig, SystemConfig, Background
import traceback
from services.config.provider_keys import env_key_for_url

SYSTEM_CHARACTER_NAME = "here_system"


def _is_reserved_character_name(name: str) -> bool:
    normalized = str(name or "").strip()
    return normalized == SYSTEM_CHARACTER_NAME


def is_placeholder_character_name(name: str) -> bool:
    text = str(name or "").strip()
    if not text:
        return False
    return text.startswith("角色") or text.lower() in {"testchar", "default", "character"}

def load_characters(rows: list[dict]) -> list[Character]:
    characters = []
    original_keys = Counter(
        unicodedata.normalize("NFC", memory_slug(row["name"])).casefold()
        for row in rows if "character_id" not in row
    )
    names = set()
    directories = set()
    ids = set()
    for row in rows:
        name = str(row["name"]).strip()
        original = "character_id" not in row
        if original:
            directory = memory_slug(name)
            # A shared folder has no verifiable owner. Leave it untouched.
            if original_keys[unicodedata.normalize("NFC", directory).casefold()] > 1:
                directory = ""
            row = {**row, "character_id": uuid5(NAMESPACE_URL, "here:character:" + name).hex,
                   "memory_directory": directory}
        character = Character.model_validate(row)
        if not name or name.casefold() in names or character.character_id in ids:
            raise ValueError("角色名称或标识重复")
        names.add(name.casefold())
        ids.add(character.character_id)
        directory = character.memory_directory or character.character_id
        if directory != memory_slug(directory) or "\x00" in directory:
            raise ValueError("角色记忆目录无效")
        key = unicodedata.normalize("NFC", directory).casefold()
        if key in directories:
            raise ValueError("角色记忆目录重复")
        directories.add(key)
        characters.append(character)
    return characters


class ConfigManager:
    """
    配置管理器：负责加载、保存和管理应用的全局配置。
    使用单例模式确保全局只有一个配置实例。
    """
    _instance: Optional['ConfigManager'] = None
    _config: Optional[AppConfig] = None
    
    _VERSION_PATH = Path("VERSION")

    def _refresh_paths(self) -> None:
        self._paths = get_app_paths()
        seed_defaults(self._paths)
        self._API_CONFIG_PATH = self._paths.config_dir / "api.yaml"
        self._CHARACTERS_CONFIG_PATH = self._paths.config_dir / "characters.yaml"
        self._SYSTEM_CONFIG_PATH = self._paths.config_dir / "system_config.yaml"
        self._BACKGOUND_CONFIG_PATH = self._paths.config_dir / "background.yaml"

    def __new__(cls, *args, **kwargs):
        """实现单例模式"""
        if cls._instance is None:
            cls._instance = super(ConfigManager, cls).__new__(cls)
            cls._instance._refresh_paths()
            cls._instance._load_all_configs()
        return cls._instance

    @property
    def version(self) -> str:
        """读取项目根目录 VERSION 文件，缺失时返回占位字符串。"""
        try:
            text = self._VERSION_PATH.read_text(encoding="utf-8").strip()
            return text if text else "unknown"
        except Exception:
            return "unknown"

    @property
    def config(self) -> AppConfig:
        """提供对 Pydantic AppConfig 实例的访问"""
        if self._config is None:
            # 如果配置尚未加载，尝试重新加载或抛出错误
            self._load_all_configs()
            if self._config is None:
                 raise RuntimeError("配置加载失败，无法访问配置数据。")
        return self._config

    # --- 内部加载/合并逻辑 ---
    def _load_yaml(self, file_path: Path) -> Dict[str, Any]:
        """加载单个 YAML 文件"""
        if not file_path.exists():
            print(f"警告：配置文件未找到：{file_path}")
            return {}
        try:
            with open(file_path, 'r', encoding='utf-8') as f:
                return yaml.safe_load(f)
        except Exception as e:
            raise IOError(f"加载配置文件 {file_path} 失败: {e}")

    def _load_all_configs(self) -> None:
        """加载所有配置并合并到一个结构中"""
        try:
            # 加载单个配置文件
            api_data = transform(self._load_yaml(self._API_CONFIG_PATH), encrypt=False)
            characters_data = self._load_yaml(self._CHARACTERS_CONFIG_PATH)
            system_data = self._load_yaml(self._SYSTEM_CONFIG_PATH)
            background_data = self._load_yaml(self._BACKGOUND_CONFIG_PATH)

            # 通过 Pydantic 进行验证和结构化
            api_config = ApiConfig.model_validate(api_data)
            system_config = SystemConfig.model_validate(system_data)

            # 对于 characters.yaml，它是一个列表，直接传递给 List[Character]
            if not isinstance(characters_data, list):
                characters_data = [] # 处理文件为空或格式错误的情况
            if not isinstance(background_data, list):
                background_data = [] # 处理文件为空或格式错误的情况
                
            character_list = load_characters(characters_data)
            background = [Background.model_validate(item) for item in background_data]

            # 构建顶层 AppConfig 实体
            self._config = AppConfig(
                api_config=api_config,
                system_config=system_config,
                characters=character_list,
                background_list=background
            )
            print("配置加载成功！")
        except ValidationError as e:
            self._config = None
            traceback.print_exc()
            raise ValueError(f"配置验证失败，请检查配置文件格式: \n {e.json()}") from e
        except Exception as e:
            self._config = None
            raise Exception(f"初始化配置管理器时发生错误: {e}")
            
    # --- 公共方法 ---

    def reload(self) -> None:
        """重新加载所有配置文件"""
        self._refresh_paths()
        self._load_all_configs()
        
    def save_api_config(self) -> None:
        """独立保存 API 配置到 api.yaml"""
        if self._config is None:
            print("警告：配置未加载或加载失败，无法保存 API 配置。")
            return
        
        print("正在保存 api.yaml...")
        # 将 Pydantic 实体转换为字典进行保存
        self._save_single_config(
            self._API_CONFIG_PATH, 
            transform(self.config.api_config.model_dump(by_alias=True, mode="json"), encrypt=True)
        )
        print("api.yaml 保存完成。")

    def save_system_config(self) -> None:
        """独立保存系统配置到 system_config.yaml"""
        if self._config is None:
            print("警告：配置未加载或加载失败，无法保存系统配置。")
            return
            
        print("正在保存 system_config.yaml...")
        self._save_single_config(
            self._SYSTEM_CONFIG_PATH, 
            self.config.system_config.model_dump(by_alias=True, mode="json")
        )
        print("system_config.yaml 保存完成。")

    def resolve_active_character_name(self) -> str:
        """返回当前有效角色名；配置无效时回退到第一个角色。"""
        characters = list(self.config.characters or [])
        names = [str(c.name or "").strip() for c in characters if str(c.name or "").strip()]
        active = str(getattr(self.config.system_config, "active_character_name", "") or "").strip()
        if active and active in names:
            return active
        if names:
            return names[0]
        return SYSTEM_CHARACTER_NAME

    def set_active_character_name(self, name: str) -> str:
        """设置并保存当前角色；若传入无效角色则回退到有效角色。"""
        wanted = str(name or "").strip()
        names = [str(c.name or "").strip() for c in self.config.characters if str(c.name or "").strip()]
        if wanted not in names:
            wanted = names[0] if names else SYSTEM_CHARACTER_NAME
        sc = self.config.system_config.model_copy(deep=True)
        sc.active_character_name = wanted
        self.config.system_config = sc
        self.save_system_config()
        return wanted

    def rename_character(self, old_name: str, new_name: str) -> str:
        """重命名角色并保存 characters.yaml / active_character_name。

        返回最终角色名；不允许自动重命名内置系统角色，也不允许覆盖已有角色。
        """
        old = str(old_name or "").strip()
        new = str(new_name or "").strip()
        if not old or not new:
            return self.resolve_active_character_name()
        if old == new:
            return old
        if _is_reserved_character_name(old):
            return old
        if not is_placeholder_character_name(old):
            return old
        characters = list(self.config.characters or [])
        target = None
        for character in characters:
            name = str(character.name or "").strip()
            if name.casefold() == new.casefold() and name != old:
                return old
            if name == old:
                target = character
        if target is None:
            return self.resolve_active_character_name()
        target.name = new
        self.save_characters_config()
        active = self.resolve_active_character_name()
        if active == old or str(getattr(self.config.system_config, "active_character_name", "") or "").strip() == old:
            return self.set_active_character_name(new)
        return new

    def save_characters_config(self) -> None:
        """独立保存角色列表配置到 characters.yaml"""
        if self._config is None:
            print("警告：配置未加载或加载失败，无法保存角色配置。")
            return
            
        print("正在保存 characters.yaml...")
        # 角色列表需要将每个 Character 实体转换为字典
        characters_data = [char.model_dump(by_alias=True, mode="json") for char in self.config.characters]
        self._save_single_config(self._CHARACTERS_CONFIG_PATH, characters_data)
        print("characters.yaml 保存完成。")
    
    def _save_single_config(self, file_path: Path, data: Union[Dict, List]) -> None:
        """保存单个配置到 YAML 文件（原子操作）"""
        import tempfile
        import os

        file_path.parent.mkdir(parents=True, exist_ok=True) # 确保目录存在

        # 使用临时文件实现原子写入
        fd = None
        temp_path = None
        try:
            # 在同一目录下创建临时文件，确保在同一文件系统上以支持原子重命名
            fd, temp_path = tempfile.mkstemp(
                dir=file_path.parent,
                prefix=f".{file_path.name}.",
                suffix=".tmp"
            )

            # 将数据序列化为 YAML 并写入临时文件
            with os.fdopen(fd, 'w', encoding='utf-8') as f:
                fd = None  # fdopen 会接管文件描述符
                yaml.dump(data, f, allow_unicode=True, default_flow_style=False, sort_keys=False)

            # 原子替换：成功写入后才替换原文件
            os.replace(temp_path, file_path)
            temp_path = None  # 标记已成功移动

        except Exception as e:
            # 清理临时文件
            if fd is not None:
                try:
                    os.close(fd)
                except:
                    pass
            if temp_path is not None and os.path.exists(temp_path):
                try:
                    os.unlink(temp_path)
                except:
                    pass
            # 向调用方抛出异常，而不是吞掉
            raise RuntimeError(f"保存配置到 {file_path} 失败: {e}") from e

    def memory_key(self, name: str) -> str:
        character = self.get_character_by_name(name)
        if character is None:
            raise ValueError("角色不存在")
        return character.memory_directory or character.character_id

    def get_character_by_name(self, name: str) -> Optional[Character]:
        """根据角色名称获取角色配置实体"""
        for char in self.config.characters:
            if char.name.lower() == name.lower():
                return char
        return None

    def get_hermes_config(self) -> Dict[str, Any]:
        api = self.config.api_config
        enabled_toolsets = list(api.hermes_enabled_toolsets or [])
        if not enabled_toolsets:
            enabled_toolsets = ["memory", "session_search"]
        if "memory" in enabled_toolsets and "session_search" not in enabled_toolsets:
            enabled_toolsets.append("session_search")
        return {
            "max_iterations": int(api.hermes_max_iterations),
            "enabled_toolsets": enabled_toolsets,
            "disabled_toolsets": list(api.hermes_disabled_toolsets or []),
            "reasoning_config": dict(api.hermes_reasoning_config or {}),
            "max_tokens": api.hermes_max_tokens,
            "stream": bool(api.hermes_streaming),
            "use_internal_memory": bool(getattr(api, "hermes_use_internal_memory", True)),
        }

    def get_internal_agent_config(self) -> Dict[str, Any]:
        api = self.config.api_config
        explicit_url = str(getattr(api, "internal_agent_base_url", "") or "").strip()
        explicit_key = str(getattr(api, "internal_agent_api_key", "") or "").strip()
        provider = str(getattr(api, "internal_agent_provider", "") or "").strip()
        model = str(getattr(api, "internal_agent_model", "") or "").strip()

        profile = self._profile_pair(api.agent_profile, "base_url")
        if profile:
            explicit_url = profile["base_url"]
            explicit_key = profile["api_key"]

        return {
            "provider": provider,
            "model": model,
            "base_url": explicit_url,
            "api_key": explicit_key,
        }

    def resolve_provider_profile(self, profile_name: str) -> Dict[str, str]:
        """解析供应商档案，返回 {base_url, api_key}；无效名称返回空 dict。"""
        name = str(profile_name or "").strip()
        if not name:
            return {}
        if self._config is None:
            return {}
        profiles = getattr(self.config.api_config, "provider_profiles", None) or {}
        profile = profiles.get(name)
        if profile is None:
            return {}

        base_url = str(getattr(profile, "base_url", "") or "").strip()
        api_key = str(getattr(profile, "api_key", "") or "").strip()

        if not api_key:
            env_name = str(profile.api_key_env or "").strip()
            if env_name:
                api_key = env_key_for_url(base_url, env_name)
            if not api_key:
                guessed = name.upper().replace("-", "_").replace(" ", "_") + "_API_KEY"
                api_key = env_key_for_url(base_url, guessed)
        return {"base_url": base_url, "api_key": api_key}

    def _profile_pair(self, name: str, url_field: str) -> Dict[str, str]:
        # The UI may have saved the adapter's default URL alongside an empty key.
        # Never combine a single profile field with those per-service settings.
        profile = self.resolve_provider_profile(name)
        if not profile.get("base_url") or not profile.get("api_key"):
            return {}
        return {url_field: profile["base_url"], "api_key": profile["api_key"]}

    def get_adapter_extra_config(self, kind: str, provider_key: str) -> Dict[str, Any]:
        """读取某类适配器在指定 provider/slug 下的扩展配置（扁平 dict）。"""
        pk = (provider_key or "").strip()
        if self._config is None:
            return {}
        ac = self.config.api_config
        if kind == "tts":
            src = ac.tts_extra_configs or {}
        elif kind == "asr":
            src = ac.asr_extra_configs or {}
        elif kind == "t2i":
            src = ac.t2i_extra_configs or {}
        else:
            return {}
        return dict(src.get(pk, {}) or {})

    def merged_tts_factory_kwargs(self, adapter_name: str, base_kwargs: Dict[str, Any]) -> Dict[str, Any]:
        from services.config.adapter_extra_kwargs import filter_kwargs_for_ctor
        from services.tts.tts_manager import TTSAdapterFactory

        slug = (adapter_name or "").strip().lower()
        cls = TTSAdapterFactory._adapters.get(slug)
        out = dict(base_kwargs)
        if cls is None:
            return out

        extra = self.get_adapter_extra_config("tts", slug)
        out.update(filter_kwargs_for_ctor(cls, extra))
        if slug == "openai-tts":
            out.update(self._profile_pair(self.config.api_config.tts_profile, "base_url"))
        return out

    def merged_t2i_factory_kwargs(self, adapter_name: str, base_kwargs: Dict[str, Any]) -> Dict[str, Any]:
        from services.config.adapter_extra_kwargs import filter_kwargs_for_ctor
        from services.t2i.t2i_manager import T2IAdapterFactory

        name = (adapter_name or "").strip().lower()
        cls = T2IAdapterFactory._adapters.get(name)
        out = dict(base_kwargs)
        if cls is None:
            return out

        extra = self.get_adapter_extra_config("t2i", name)
        out.update(filter_kwargs_for_ctor(cls, extra))
        if name in {"openai-gpt-image", "openai-responses-image"}:
            out.update(self._profile_pair(self.config.api_config.t2i_profile, "api_url"))
        return out
