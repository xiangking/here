"""Google Gemini image generation and editing through the Interactions API."""
from __future__ import annotations

import base64
from pathlib import Path

import requests
from PIL import Image

from services.config.provider_keys import env_key_for_url
from services.t2i.t2i_adapter import ImageAPIAdapter, _file_to_data_url, save_generated_image

BASE_URL = "https://generativelanguage.googleapis.com/v1beta"
MODELS = ["gemini-nano-banana-3", "gemini-nano-banana-2.1", "gemini-3.1-flash-lite-image",
          "gemini-3.1-flash-image", "gemini-3-pro-image", "gemini-2.5-flash-image"]


class GeminiImageAdapter(ImageAPIAdapter):
    def __init__(self, api_url: str = BASE_URL, api_key: str = "", default_model: str = MODELS[0],
                 aspect_ratio: str = "1:1", image_size: str = "1K", background: str = "auto",
                 timeout_s: float = 600):
        url = (api_url or BASE_URL).strip().rstrip("/")
        if not url.endswith("/interactions"):
            url += "/interactions" if url.endswith("/v1beta") else "/v1beta/interactions"
        super().__init__(url, default_model or MODELS[0], timeout_s, "interactions")
        self.api_key = (str(api_key or "").strip() or env_key_for_url(url, "GEMINI_API_KEY")
                        or env_key_for_url(url, "GOOGLE_API_KEY"))
        self.aspect_ratio = aspect_ratio
        self.image_size = image_size
        self.background = background

    @classmethod
    def get_config_schema(cls) -> dict[str, dict]:
        return {
            "api_url": {"type": "str", "default": BASE_URL},
            "api_key": {"type": "password", "default": ""},
            "default_model": {"type": "str", "default": MODELS[0], "choices": MODELS, "editable": True},
            "aspect_ratio": {"type": "select", "default": "1:1",
                             "choices": ["auto", "1:1", "2:3", "3:2", "3:4", "4:3", "4:5", "5:4", "9:16", "16:9", "21:9"]},
            "image_size": {"type": "select", "default": "1K", "choices": ["auto", "1K", "2K", "4K", "8K"]},
            "background": {"type": "select", "default": "auto", "choices": ["auto", "transparent", "opaque"]},
            "timeout_s": {"type": "float", "default": 600, "min": 1, "max": 1800},
        }

    def _payload(self, prompt: str, **options) -> dict:
        inputs = [{"type": "text", "text": prompt}]
        reference = str(options.get("reference_image_path") or "").strip()
        if reference:
            if reference.startswith("https://"):
                inputs.append({"type": "image", "uri": reference})
            else:
                source = reference if reference.startswith("data:image/") else _file_to_data_url(reference)
                header, data = source.split(",", 1)
                inputs.append({"type": "image", "mime_type": header[5:].split(";")[0], "data": data})
        output = {"type": "image", "mime_type": "image/png"}
        for field in ("aspect_ratio", "image_size", "background"):
            value = options.get(field) or getattr(self, field)
            if value and value != "auto":
                output[field] = value
        return {"model": self.current_model, "input": inputs, "response_format": output, "store": False}

    def generate_image(self, prompt: str, file_path: str | None = None, **kwargs) -> str | None:
        if not self.api_key:
            print("Gemini 生图缺少 API 密钥")
            return None
        try:
            body = self._payload(prompt, **kwargs)
            response = requests.post(
                self.api_url, json=body, timeout=(15, self.timeout_s), allow_redirects=False,
                headers={"x-goog-api-key": self.api_key, "Api-Revision": "2026-05-20"},
            )
            if response.status_code != 200:
                print(f"Gemini 生图失败 HTTP {response.status_code}")
                return None
            result = response.json()
            if result.get("error") or result.get("status") not in (None, "completed"):
                return None
            for step in result.get("steps", []):
                if step.get("type") != "model_output":
                    continue
                for part in step.get("content", []):
                    if part.get("type") == "image" and part.get("data"):
                        return save_generated_image(
                            base64.b64decode(part["data"], validate=True),
                            Path(file_path or "temp_gemini_image.png"),
                            transparent=body["response_format"].get("background") == "transparent",
                        )
        except (OSError, ValueError, TypeError, AttributeError, Image.DecompressionBombError) as exc:
            print(f"Gemini 生图失败 ({type(exc).__name__})")
        return None
