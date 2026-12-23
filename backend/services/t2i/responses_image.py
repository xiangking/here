"""Image generation through the streaming Responses API."""
from __future__ import annotations

import base64
import io
import json
from pathlib import Path
from typing import Any, Iterable

import requests
from PIL import Image

from services.config.provider_keys import env_key_for_url
from services.t2i.protocols import T2IAdapter
from services.t2i.t2i_adapter import _file_to_data_url, _is_http_url

BASE_URL = "https://api.novamailio.com/v1"
MAIN_MODEL = "gpt-6.1-sol"
IMAGE_MODEL = "gpt-image-2.5-flare"


def _events(lines: Iterable[bytes]):
    parts = []
    for line in lines:
        if line.startswith(b"data:"):
            parts.append(line[5:].lstrip())
        elif not line and parts:
            body = b"\n".join(parts)
            parts.clear()
            if body == b"[DONE]":
                return
            yield json.loads(body)
    if parts and parts != [b"[DONE]"]:
        yield json.loads(b"\n".join(parts))


def _image_result(lines: Iterable[bytes]) -> bytes:
    result = None
    for event in _events(lines):
        kind = event.get("type")
        if kind in ("error", "response.failed", "response.incomplete"):
            raise ValueError("Responses 生图失败或未完成")
        if kind == "response.output_item.done":
            items = [event["item"]]
        elif kind == "response.completed":
            response = event["response"]
            if response.get("error") or response.get("status") not in (None, "completed"):
                raise ValueError("Responses 生图未正常结束")
            items = response.get("output") or []
        else:
            continue
        for item in items:
            if item.get("type") == "image_generation_call" and item.get("result"):
                result = item["result"]
        if kind == "response.completed":
            break
    if not result:
        raise ValueError("Responses 未返回最终图片")
    return base64.b64decode(result, validate=True)


class ResponsesImageAdapter(T2IAdapter):
    def __init__(self, api_url: str = BASE_URL, api_key: str = "",
                 main_model: str = MAIN_MODEL, image_model: str = IMAGE_MODEL,
                 size: str = "1024x1024", quality: str = "medium",
                 background: str = "auto", timeout_s: float = 600):
        url = api_url.strip().rstrip("/")
        if not url.endswith("/responses"):
            url += "/responses" if url.endswith("/v1") else "/v1/responses"
        self.api_url = url
        self.api_key = api_key.strip() or env_key_for_url(url, "NOVAMAILIO_API_KEY") or env_key_for_url(url)
        self.main_model = main_model.strip() or MAIN_MODEL
        self.image_model = image_model.strip() or IMAGE_MODEL
        self.size = size
        self.quality = quality
        self.background = background
        self.timeout_s = float(timeout_s or 600)

    @classmethod
    def get_config_schema(cls) -> dict[str, dict]:
        return {
            "api_url": {"type": "str", "default": BASE_URL},
            "api_key": {"type": "password", "default": ""},
            "main_model": {"type": "str", "default": MAIN_MODEL},
            "image_model": {"type": "str", "default": IMAGE_MODEL},
            "size": {"type": "str", "default": "1024x1024"},
            "quality": {"type": "select", "default": "medium", "choices": ["auto", "low", "medium", "high"]},
            "background": {"type": "select", "default": "auto", "choices": ["auto", "opaque", "transparent"]},
            "timeout_s": {"type": "float", "default": 600, "min": 1, "max": 3600},
        }

    def switch_model(self, model_info: dict[str, Any]) -> None:
        self.image_model = model_info.get("image_model") or model_info.get("model") or self.image_model

    def _payload(self, prompt: str, options: dict[str, Any]) -> dict:
        content = [{"type": "input_text", "text": prompt}]
        reference = options.get("reference_image_path")
        if reference:
            url = reference if _is_http_url(reference) else _file_to_data_url(reference)
            content.append({"type": "input_image", "image_url": url})
        size = options.get("size")
        if not size and options.get("width") and options.get("height"):
            size = f"{int(options['width'])}x{int(options['height'])}"
        tool = {"type": "image_generation", "model": self.image_model,
                "size": size or self.size, "quality": options.get("quality") or self.quality}
        background = options.get("background") or self.background
        if background != "auto":
            tool["background"] = background
        return {
            "model": self.main_model, "store": False, "stream": True,
            "input": [{"role": "user", "content": content}],
            "tools": [tool], "tool_choice": {"type": "image_generation"},
        }

    def generate_image(self, prompt: str, file_path: str | None = None, **kwargs) -> str | None:
        if not self.api_key:
            print("Responses 生图缺少 API 密钥")
            return None
        headers = {"Authorization": f"Bearer {self.api_key}", "Accept": "text/event-stream"}
        try:
            payload = self._payload(prompt, kwargs)
            with requests.post(self.api_url, headers=headers, json=payload, stream=True,
                               timeout=(15, self.timeout_s), allow_redirects=False) as response:
                if response.status_code != 200:
                    print(f"Responses 生图请求失败 HTTP {response.status_code}")
                    return None
                data = _image_result(response.iter_lines(chunk_size=65536))
            with Image.open(io.BytesIO(data)) as image:
                if image.format != "PNG":
                    raise ValueError("预期 PNG 图片")
                image.load()
                if payload["tools"][0].get("background") == "transparent":
                    if image.convert("RGBA").getchannel("A").getextrema()[0] == 255:
                        raise ValueError("未返回透明背景")
            target = Path(file_path or "temp_responses_image.png")
            target.write_bytes(data)
            return str(target)
        except (OSError, ValueError, KeyError, TypeError, Image.DecompressionBombError) as exc:
            # Do not log headers, prompts, reference images or server bodies.
            print(f"Responses 生图失败 ({type(exc).__name__})")
            return None
