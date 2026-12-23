from __future__ import annotations

import json
import tempfile
import threading
from concurrent.futures import Future, ThreadPoolExecutor
from typing import Any, Callable

from bridge import hooks
from bridge.deps import Path, hashlib


class ImageJobs:
    """Keep slow image calls off RPC workers and share identical in-flight work."""

    def __init__(self) -> None:
        self.pool = ThreadPoolExecutor(max_workers=2, thread_name_prefix="here-images")
        self.lock = threading.Lock()
        self.pending: dict[str, Future] = {}

    def submit(self, key: str, generate: Callable[[], str]) -> Future:
        with self.lock:
            if key in self.pending:
                return self.pending[key]
            if len(self.pending) >= 8:
                raise RuntimeError("生图队列已满")
            job = self.pool.submit(generate)
            self.pending[key] = job

        def forget(_: Future) -> None:
            with self.lock:
                self.pending.pop(key, None)

        job.add_done_callback(forget)
        return job

    def shutdown(self) -> None:
        self.pool.shutdown(wait=False, cancel_futures=True)


def generate_image(self, payload: dict[str, Any]) -> dict[str, Any]:
    if self.t2i is None:
        raise RuntimeError("当前生图适配器未成功初始化。")
    prompt = str(payload.get("prompt") or "").strip()
    if not prompt:
        raise ValueError("生图提示词不能为空。")
    hooks.event("status", {"text": "正在生成图片…", "busy": True})
    path = self.t2i.t2i(prompt, **dict(payload.get("options") or {}))
    hooks.event("status", {"text": "图片生成完成。" if path else "图片生成失败。", "busy": False})
    return {"path": str(path or "")}


def generate_realtime_sprite(self, payload: dict[str, Any]) -> dict[str, Any]:
    system = self.config.config.system_config
    if not bool(system.sprite_realtime_enabled):
        return {"path": "", "enabled": False}
    manager = self.t2i
    if manager is None:
        raise RuntimeError("实时立绘已启用，但当前生图适配器未成功初始化。")
    character_name = str(payload.get("character_name") or self.config.resolve_active_character_name()).strip()
    emotion = str(payload.get("emotion") or "neutral").strip() or "neutral"
    scene = str(payload.get("scene") or "normal").strip() or "normal"
    template = str(system.sprite_realtime_prompt_template or "").strip() or (
        "{character_name}, {emotion} expression, {scene}, anime style, high quality, "
        "detailed, masterpiece, white background, full body, standing pose"
    )
    try:
        prompt = template.format(character_name=character_name, emotion=emotion, scene=scene)
    except (KeyError, ValueError) as exc:
        raise ValueError(f"实时立绘提示词模板无效：{exc}") from exc
    cache_root = Path(str(system.sprite_realtime_cache_dir or "")).expanduser()
    if not str(system.sprite_realtime_cache_dir or "").strip():
        cache_root = self.paths.cache_dir / "sprite_cache"
    cache_root.mkdir(parents=True, exist_ok=True)
    api = self.config.config.api_config
    adapter = getattr(manager, "t2i_adapter", None)
    settings = {key: getattr(adapter, key, None) for key in (
        "api_url", "api_format", "current_model", "main_model", "image_model",
        "size", "quality", "background", "output_format", "aspect_ratio", "image_size",
    )}
    fingerprint = json.dumps([prompt, api.t2i_provider, settings], sort_keys=True, default=str)
    cache_key = hashlib.sha256(fingerprint.encode("utf-8")).hexdigest()[:16]
    safe_name = self._safe_asset_name(character_name, "character")
    cache_path = cache_root / f"{safe_name}_{cache_key}.png"
    character = self.config.get_character_by_name(character_name)
    info = {"enabled": True, "scale": float(getattr(character, "sprite_scale", 1.0) or 1.0)}
    if cache_path.is_file():
        return {**info, "path": str(cache_path), "cached": True}

    def generate() -> str:
        if cache_path.is_file():
            return str(cache_path)
        # Readers must never see an incomplete image, even during shutdown.
        with tempfile.TemporaryDirectory(dir=cache_root) as staging:
            target = Path(staging) / "sprite.png"
            result = manager.t2i(prompt, file_path=str(target))
            if not result or not target.is_file() or not target.stat().st_size:
                return ""
            target.replace(cache_path)
        return str(cache_path)

    job = self.image_jobs.submit(str(cache_path), generate)
    request_id = payload.get("request_id")
    if not request_id:
        return {**info, "path": job.result(), "cached": False}

    def finished(done: Future) -> None:
        if not done.cancelled() and self.t2i is manager:
            path = "" if done.exception() else done.result()
            hooks.event("sprite_ready", {**info, "path": path, "request_id": request_id})

    job.add_done_callback(finished)
    return {**info, "path": "", "pending": True, "cached": False}
