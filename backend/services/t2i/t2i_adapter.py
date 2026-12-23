from __future__ import annotations

import base64
import io
import mimetypes
import os
from pathlib import Path
from typing import Any, Dict, Optional
from urllib.parse import urlparse

import requests
from PIL import Image

from services.t2i.protocols import T2IAdapter
from services.config.provider_keys import env_key_for_url


DEFAULT_FAL_BASE_URL = "https://fal.run"
DEFAULT_FAL_GROK_ENDPOINT = "xai/grok-imagine-image"
DEFAULT_FAL_GROK_EDIT_URL = f"{DEFAULT_FAL_BASE_URL}/{DEFAULT_FAL_GROK_ENDPOINT}/edit"
DEFAULT_OPENROUTER_CHAT_COMPLETIONS_URL = "https://openrouter.ai/api/v1/chat/completions"
GROK_MODEL = "grok-imagine-image-2.0"
GROK_URL = "https://api.grok.com/v1"
DEFAULT_OPENROUTER_GROK_MODEL = "x-ai/" + GROK_MODEL


def _normalize_image_generation_url(api_url: str) -> str:
    url = str(api_url or "").strip().rstrip("/")
    if not url:
        return url
    if url.endswith("/images/generations"):
        return url
    if url.endswith("/v1"):
        return f"{url}/images/generations"
    return f"{url}/v1/images/generations"


def _normalize_image_edit_url(api_url: str) -> str:
    url = str(api_url or "").strip().rstrip("/")
    if not url:
        return url
    if url.endswith("/images/edits"):
        return url
    if url.endswith("/images/generations"):
        return f"{url[: -len('/images/generations')]}/images/edits"
    if url.endswith("/v1"):
        return f"{url}/images/edits"
    return f"{url}/v1/images/edits"


def _looks_like_openrouter_url(api_url: str) -> bool:
    return urlparse(str(api_url or "")).hostname == "openrouter.ai"


def _normalize_openrouter_chat_url(api_url: str) -> str:
    raw = str(api_url or "").strip().rstrip("/")
    if not raw:
        return DEFAULT_OPENROUTER_CHAT_COMPLETIONS_URL
    parsed = urlparse(raw)
    path = parsed.path.rstrip("/")
    if _looks_like_openrouter_url(raw):
        if path.endswith("/api/v1/chat/completions"):
            return raw
        return DEFAULT_OPENROUTER_CHAT_COMPLETIONS_URL
    if raw.endswith("/chat/completions"):
        return raw
    if raw.endswith("/api/v1"):
        return f"{raw}/chat/completions"
    if raw.endswith("/v1"):
        return f"{raw}/chat/completions"
    return raw


def _openrouter_model_from_url(api_url: str) -> str:
    raw = str(api_url or "").strip()
    if not _looks_like_openrouter_url(raw):
        return ""
    parsed = urlparse(raw)
    parts = [part for part in parsed.path.strip("/").split("/") if part]
    if len(parts) >= 2 and parts[-1] == "api" and parts[0] != "api":
        return "/".join(parts[:-1])
    return ""


def _grok_model(model: str | None, *, router: bool) -> str:
    name = str(model or "").strip()
    if name in {"", DEFAULT_FAL_GROK_ENDPOINT, "grok-imagine-image-quality", "grok-imagine-image-pro",
                "x-ai/grok-imagine-image-quality", "x-ai/grok-imagine-image-pro", GROK_MODEL,
                DEFAULT_OPENROUTER_GROK_MODEL}:
        return DEFAULT_OPENROUTER_GROK_MODEL if router else GROK_MODEL
    return name


def save_generated_image(data: bytes, target: Path, *, transparent: bool = False) -> str:
    """Check the actual file format before publishing a cache entry."""
    with Image.open(io.BytesIO(data)) as image:
        image.load()
        if transparent and image.convert("RGBA").getchannel("A").getextrema()[0] == 255:
            raise ValueError("未返回透明背景")
        if target.suffix.lower() == ".png" and image.format != "PNG":
            image.save(target, format="PNG")
        else:
            target.write_bytes(data)
    return str(target.absolute())


def _is_http_url(value: str) -> bool:
    return value.startswith("http://") or value.startswith("https://")


def _file_to_data_url(path: str) -> str:
    source = Path(path).expanduser()
    mime_type = mimetypes.guess_type(source.name)[0] or "image/png"
    raw = base64.b64encode(source.read_bytes()).decode("ascii")
    return f"data:{mime_type};base64,{raw}"


def _split_fal_url(api_url: str, fallback_endpoint: str) -> tuple[str, str, str, str]:
    raw = str(api_url or "").strip().rstrip("/")
    if not raw:
        raw = DEFAULT_FAL_GROK_EDIT_URL
    parsed = urlparse(raw)
    path = parsed.path.strip("/")
    fallback = fallback_endpoint.strip("/")
    endpoint = fallback
    model_overrides_url = bool(fallback and fallback != DEFAULT_FAL_GROK_ENDPOINT)
    base_url = f"{parsed.scheme}://{parsed.netloc}" if parsed.scheme and parsed.netloc else DEFAULT_FAL_BASE_URL
    if path:
        if path.endswith("/edit"):
            path_endpoint = path[: -len("/edit")].strip("/") or endpoint
            endpoint = endpoint if model_overrides_url else path_endpoint
        else:
            path_endpoint = path
            endpoint = endpoint if model_overrides_url else path_endpoint
        generation_url = f"{base_url}/{endpoint}"
        edit_url = f"{generation_url}/edit"
    else:
        generation_url = f"{base_url}/{endpoint}"
        edit_url = f"{generation_url}/edit"
    return base_url.rstrip("/"), endpoint, generation_url.rstrip("/"), edit_url.rstrip("/")


def _clean_fal_key(value: str) -> str:
    token = str(value or "").strip()
    if token.lower().startswith("key "):
        return token[4:].strip()
    return token


def _image_value_to_bytes(value: Any) -> bytes | None:
    if isinstance(value, list):
        for item in value:
            image_data = _image_value_to_bytes(item)
            if image_data is not None:
                return image_data
        return None

    if isinstance(value, str):
        raw = value.strip()
        if not raw:
            return None
        if raw.startswith("data:") and "," in raw:
            try:
                return base64.b64decode(raw.split(",", 1)[1])
            except Exception:
                return None
        if _is_http_url(raw):
            resp = requests.get(raw, timeout=60)
            resp.raise_for_status()
            return resp.content
        try:
            return base64.b64decode(raw)
        except Exception:
            return None

    if isinstance(value, dict):
        for key in ("b64_json", "base64", "data", "image"):
            image_data = _image_value_to_bytes(value.get(key))
            if image_data is not None:
                return image_data
        for key in ("url", "image_url", "imageUrl"):
            image_data = _image_value_to_bytes(value.get(key))
            if image_data is not None:
                return image_data
    return None


class ImageAPIAdapter(T2IAdapter):
    """Generic text-to-image API adapter.

    The adapter posts a simple prompt payload and accepts common image API
    response shapes with base64 payloads or image URLs.
    """

    def __init__(
        self,
        api_url: str = "http://127.0.0.1:7860/v1/images/generations",
        default_model: Optional[str] = None,
        timeout_s: float = 120.0,
        api_format: str = "auto",
        **_ignored: Any,
    ) -> None:
        self.api_url = api_url.rstrip("/")
        self.current_model = default_model
        self.timeout_s = float(timeout_s or 120.0)
        self.api_format = (api_format or "auto").strip().lower()

    @classmethod
    def get_config_schema(cls) -> dict[str, dict]:
        return {
            "api_url": {
                "type": "str",
                "label": "生图 API 地址",
                "default": "http://127.0.0.1:7860/v1/images/generations",
            },
            "api_format": {
                "type": "select",
                "label": "请求格式",
                "default": "auto",
                "options": ["auto", "openai", "simple"],
            },
            "timeout_s": {
                "type": "float",
                "label": "请求超时（秒）",
                "default": 120.0,
                "min": 1.0,
                "max": 600.0,
                "step": 1.0,
            },
        }

    def _payload(self, prompt: str, **kwargs) -> dict[str, Any]:
        api_format = str(kwargs.get("api_format") or self.api_format or "auto").lower()
        if api_format == "auto":
            api_format = "openai" if "/images/generations" in self.api_url else "simple"

        if api_format == "openai":
            size = kwargs.get("size")
            if not size:
                width = int(kwargs.get("width", 1024) or 1024)
                height = int(kwargs.get("height", 1024) or 1024)
                size = f"{width}x{height}"
            payload = {
                "prompt": prompt,
                "n": int(kwargs.get("n", 1) or 1),
                "size": size,
            }
            if self.current_model:
                payload["model"] = self.current_model
            extra = kwargs.get("extra")
            if isinstance(extra, dict):
                payload.update(extra)
            return payload

        payload = {
            "prompt": prompt,
            "negative_prompt": kwargs.get("negative_prompt", "ugly, deformed, low quality"),
            "steps": int(kwargs.get("steps", 20) or 20),
            "width": int(kwargs.get("width", 1024) or 1024),
            "height": int(kwargs.get("height", 1024) or 1024),
            "sampler_name": kwargs.get("sampler_name", "Euler a"),
            "cfg_scale": float(kwargs.get("cfg_scale", 7) or 7),
            "seed": int(kwargs.get("seed", -1) or -1),
        }
        if self.current_model:
            payload["override_settings"] = {"sd_model_checkpoint": self.current_model}
        extra = kwargs.get("extra")
        if isinstance(extra, dict):
            payload.update(extra)
        return payload

    @staticmethod
    def _first_image_bytes(data: Any) -> bytes | None:
        if isinstance(data, dict):
            images = data.get("images")
            if isinstance(images, list) and images:
                image_data = _image_value_to_bytes(images[0])
                if image_data is not None:
                    return image_data
            for key in ("image", "url", "image_url"):
                image_data = _image_value_to_bytes(data.get(key))
                if image_data is not None:
                    return image_data
            data_block = data.get("data")
            if isinstance(data_block, list) and data_block:
                image_data = _image_value_to_bytes(data_block[0])
                if image_data is not None:
                    return image_data
            choices = data.get("choices")
            if isinstance(choices, list):
                for choice in choices:
                    if not isinstance(choice, dict):
                        continue
                    for key in ("message", "delta"):
                        image_data = ImageAPIAdapter._first_image_bytes(choice.get(key))
                        if image_data is not None:
                            return image_data
                    image_data = ImageAPIAdapter._first_image_bytes(choice)
                    if image_data is not None:
                        return image_data
        return None

    def generate_image(
        self, prompt: str, file_path: Optional[str] = None, **kwargs
    ) -> Optional[str]:
        payload = self._payload(prompt, **kwargs)
        try:
            response = requests.post(self.api_url, json=payload, timeout=self.timeout_s)
            response.raise_for_status()
            data = response.json()
            image_data = self._first_image_bytes(data)
            if image_data is None:
                print("Image API returned no usable image payload.")
                return None

            if not file_path:
                file_path = os.path.join(os.getcwd(), "temp_t2i.png")
            with open(file_path, "wb") as f:
                f.write(image_data)
            return os.path.abspath(file_path)
        except Exception as e:
            print(f"Image generation API failed: {e}")
            return None

    def switch_model(self, model_info: Dict[str, Any]) -> None:
        model = (
            model_info.get("model_checkpoint")
            or model_info.get("model")
            or model_info.get("checkpoint")
            or ""
        )
        if model and self.current_model != model:
            self.current_model = str(model)


class XAIGrokImagineAdapter(ImageAPIAdapter):
    """Read the prior combined settings as well as dedicated provider entries."""

    style = ""
    default_url = ""
    model = DEFAULT_FAL_GROK_ENDPOINT

    def __init__(
        self, api_url: str = "", api_key: str = "", default_model: Optional[str] = None,
        timeout_s: float = 300, api_style: str = "auto", fal_application: str = "",
        aspect_ratio: str = "1:1", image_size: str = "auto", output_format: str = "png",
        quality: str = "auto",
    ):
        url = str(api_url or self.default_url).strip().rstrip("/")
        host = urlparse(url).hostname
        known_style = {"fal.run": "fal", "api.grok.com": "openai", "api.x.ai": "openai",
                       "openrouter.ai": "openrouter"}.get(host)
        requested = self.style or str(api_style or "auto").lower()
        if requested != "auto" and known_style and requested != known_style:
            raise ValueError("接口地址与所选生图引擎不匹配")
        style = known_style or requested
        if style == "auto":
            style = "openai" if url else "fal"
        self.api_style = style
        self.aspect_ratio = aspect_ratio
        self.image_size = image_size
        self.quality = quality
        self.output_format = output_format
        if style == "fal":
            _, model, url, self.fal_edit_url = _split_fal_url(
                url, fal_application or default_model or DEFAULT_FAL_GROK_ENDPOINT,
            )
            key_name = "FAL_KEY"
        elif style == "openrouter":
            model = _grok_model(_openrouter_model_from_url(url) or default_model, router=True)
            url = _normalize_openrouter_chat_url(url)
            key_name = "OPENROUTER_API_KEY"
        elif style == "openai":
            model = _grok_model(default_model, router=False)
            url = _normalize_image_generation_url((url or GROK_URL).removesuffix("/images/edits"))
            key_name = "XAI_API_KEY"
        else:
            raise ValueError("不支持的 Grok API 类型")
        super().__init__(api_url=url, default_model=model, timeout_s=timeout_s, api_format="openai")
        self.api_key = str(api_key or "").strip() or env_key_for_url(self.api_url, key_name)

    @classmethod
    def get_config_schema(cls) -> dict[str, dict]:
        ratios = ["auto", "1:1", "16:9", "9:16", "4:3", "3:4", "3:2", "2:3", "2:1", "1:2",
                  "19.5:9", "9:19.5", "20:9", "9:20"]
        if cls.style != "fal":
            ratios += ["21:9", "5:2"]
        sizes = ["auto", "1K", "2K"]
        if cls.style in ("openrouter", ""):
            sizes += ["4K", "0.5K"]
        schema = {
            "api_url": {"type": "str", "default": cls.default_url},
            "api_key": {"type": "password", "default": ""},
            "default_model": {"type": "str", "default": cls.model},
            "aspect_ratio": {"type": "select", "default": "1:1", "choices": ratios},
            "image_size": {"type": "select", "default": "auto", "choices": sizes},
            "timeout_s": {"type": "float", "default": 300, "min": 1, "max": 1800},
        }
        if not cls.style:
            schema["api_style"] = {"type": "select", "default": "auto", "choices": ["auto", "fal", "openrouter", "openai"]}
        if cls.style in ("openai", ""):
            schema["quality"] = {"type": "select", "default": "auto", "choices": ["auto", "low", "medium"]}
        if cls.style in ("fal", ""):
            schema["output_format"] = {"type": "select", "default": "png", "choices": ["jpeg", "png", "webp"]}
        return schema

    def _openrouter_payload(self, prompt: str, **kwargs) -> dict[str, Any]:
        reference_image_path = str(kwargs.get("reference_image_path") or "").strip()
        content: str | list[dict[str, Any]]
        if reference_image_path:
            image_url = (
                reference_image_path
                if _is_http_url(reference_image_path) or reference_image_path.startswith("data:")
                else _file_to_data_url(reference_image_path)
            )
            content = [
                {"type": "text", "text": prompt},
                {"type": "image_url", "image_url": {"url": image_url}},
            ]
        else:
            content = prompt
        model = _grok_model(kwargs.get("model") or self.current_model, router=True)
        raw_modalities = kwargs.get("modalities") or (["image", "text"] if model.startswith("google/") else ["image"])
        modalities = [raw_modalities] if isinstance(raw_modalities, str) else list(raw_modalities)
        payload: dict[str, Any] = {
            "model": model,
            "messages": [{"role": "user", "content": content}],
            "modalities": modalities,
        }
        image_config = dict(kwargs.get("image_config") or {})
        aspect_ratio = str(kwargs.get("aspect_ratio") or self.aspect_ratio or "").strip()
        if aspect_ratio and aspect_ratio != "auto":
            image_config.setdefault("aspect_ratio", aspect_ratio)
        image_size = str(kwargs.get("image_size") or kwargs.get("size") or self.image_size or "").strip()
        if image_size and image_size.lower() != "auto":
            image_config.setdefault("image_size", image_size)
        if image_config:
            payload["image_config"] = image_config
        extra = kwargs.get("extra")
        if isinstance(extra, dict):
            payload.update(extra)
        return payload

    def _request(self, prompt: str, **options) -> tuple[str, dict, str]:
        if self.api_style == "openrouter":
            return self.api_url, self._openrouter_payload(prompt, **options), f"Bearer {self.api_key}"

        reference = str(options.get("reference_image_path") or "").strip()
        if reference and not _is_http_url(reference) and not reference.startswith("data:image/"):
            reference = _file_to_data_url(reference)
        url = self.api_url
        ratio = options.get("aspect_ratio") or self.aspect_ratio
        resolution = str(options.get("resolution") or options.get("image_size") or self.image_size).lower()
        body = {"prompt": prompt, "aspect_ratio": ratio}
        if resolution in ("1k", "2k"):
            body["resolution"] = resolution
        if self.api_style == "fal":
            body["num_images"] = int(options.get("num_images") or options.get("n") or 1)
            body["output_format"] = options.get("output_format") or self.output_format
            if reference:
                url = self.fal_edit_url
                body["image_urls"] = [reference]
            return url, body, f"Key {_clean_fal_key(self.api_key)}"

        body.update(model=self.current_model, n=int(options.get("n") or 1), response_format="b64_json")
        if self.current_model == GROK_MODEL:
            body["quality"] = options.get("quality") or self.quality
        if reference:
            url = _normalize_image_edit_url(url)
            body["image"] = {"type": "image_url", "url": reference}
        return url, body, f"Bearer {self.api_key}"

    def generate_image(self, prompt: str, file_path: Optional[str] = None, **kwargs) -> Optional[str]:
        if not self.api_key:
            print(f"Missing image API key ({self.api_style})")
            return None
        try:
            url, body, auth = self._request(prompt, **kwargs)
            response = requests.post(url, headers={"Authorization": auth}, json=body,
                                     timeout=self.timeout_s, allow_redirects=False)
            if response.status_code != 200:
                print(f"Image request failed ({self.api_style}, HTTP {response.status_code})")
                return None
            data = self._first_image_bytes(response.json())
            if not data:
                return None
            return save_generated_image(data, Path(file_path or "temp_xai_image.png"))
        except (OSError, ValueError, TypeError, Image.DecompressionBombError) as exc:
            print(f"Image generation failed ({self.api_style}, {type(exc).__name__})")
            return None


class GrokImageAdapter(XAIGrokImagineAdapter):
    style = "openai"
    default_url = GROK_URL
    model = GROK_MODEL


class FalImageAdapter(XAIGrokImagineAdapter):
    style = "fal"
    default_url = DEFAULT_FAL_BASE_URL


class OpenRouterImageAdapter(XAIGrokImagineAdapter):
    style = "openrouter"
    default_url = DEFAULT_OPENROUTER_CHAT_COMPLETIONS_URL
    model = DEFAULT_OPENROUTER_GROK_MODEL


class OpenAIGPTImageAdapter(ImageAPIAdapter):
    """OpenAI GPT Image adapter using the Images API.

    The defaults mirror the GPT Image playground style: provider URL, API key,
    model, and image-generation mode are explicit config fields while the
    underlying request stays OpenAI-compatible.
    """

    def __init__(
        self,
        api_url: str = "https://api.openai.com/v1",
        api_key: str = "",
        default_model: Optional[str] = "gpt-image-2.6-flare",
        timeout_s: float = 600.0,
        size: str = "auto",
        quality: str = "auto",
        background: str = "auto",
        output_format: str = "png",
        output_compression: Optional[int] = None,
        moderation: str = "auto",
        stream_images: bool = False,
        stream_partial_images: int = 2,
        **kwargs: Any,
    ) -> None:
        super().__init__(
            api_url=_normalize_image_generation_url(api_url),
            default_model=default_model,
            timeout_s=timeout_s,
            api_format="openai",
            **kwargs,
        )
        # 按最终生效的 api_url 决定可读的环境变量，不再跨供应商回退。
        self.api_key = str(api_key or env_key_for_url(self.api_url) or "").strip()
        self.size = str(size or "auto").strip()
        self.quality = str(quality or "auto").strip()
        self.background = str(background or "auto").strip()
        self.output_format = str(output_format or "png").strip()
        self.output_compression = output_compression
        self.moderation = str(moderation or "auto").strip()
        self.stream_images = bool(stream_images)
        self.stream_partial_images = int(stream_partial_images or 2)
        self.edit_api_url = _normalize_image_edit_url(api_url)

    @classmethod
    def get_config_schema(cls) -> dict[str, dict]:
        return {
            "api_url": {
                "type": "str",
                "label": "Base URL",
                "default": "https://api.openai.com/v1",
            },
            "api_key": {
                "type": "password",
                "label": "OpenAI API key",
                "default": "",
            },
            "default_model": {
                "type": "str",
                "label": "Model",
                "default": "gpt-image-2.6-flare",
                "choices": ["gpt-image-2.6-flare", "gpt-image-2.6-sunburst", "gpt-image-2"],
                "editable": True,
            },
            "size": {
                "type": "str",
                "label": "Size",
                "default": "auto",
            },
            "quality": {
                "type": "select",
                "label": "Quality",
                "default": "auto",
                "choices": ["auto", "low", "medium", "high"],
            },
            "background": {
                "type": "select",
                "label": "Background",
                "default": "auto",
                "choices": ["auto", "transparent", "opaque"],
            },
            "output_format": {
                "type": "select",
                "label": "Output format",
                "default": "png",
                "choices": ["png", "jpeg", "webp"],
            },
            "output_compression": {
                "type": "int",
                "label": "Output compression",
                "default": 0,
                "min": 0,
                "max": 100,
                "step": 1,
            },
            "moderation": {
                "type": "select",
                "label": "Moderation",
                "default": "auto",
                "choices": ["auto", "low"],
            },
            "stream_images": {
                "type": "bool",
                "label": "Stream images",
                "default": False,
            },
            "stream_partial_images": {
                "type": "int",
                "label": "Stream partial images",
                "default": 2,
                "min": 0,
                "max": 3,
                "step": 1,
            },
            "timeout_s": {
                "type": "float",
                "label": "Timeout seconds",
                "default": 600.0,
                "min": 1.0,
                "max": 600.0,
                "step": 1.0,
            },
        }

    def _payload(self, prompt: str, **kwargs) -> dict[str, Any]:
        payload = super()._payload(prompt, api_format="openai", **kwargs)
        size = str(kwargs.get("size") or self.size or "").strip()
        quality = str(kwargs.get("quality") or self.quality or "").strip()
        background = str(kwargs.get("background") or self.background or "").strip()
        output_format = str(kwargs.get("output_format") or self.output_format or "").strip()
        moderation = str(kwargs.get("moderation") or self.moderation or "").strip()
        output_compression = kwargs.get("output_compression", self.output_compression)
        stream_images = kwargs.get("stream_images", self.stream_images)
        stream_partial_images = int(kwargs.get("stream_partial_images", self.stream_partial_images) or 2)
        if size:
            payload["size"] = size
        if quality:
            payload["quality"] = quality
        if background and background != "auto":
            payload["background"] = background
        if output_format:
            payload["output_format"] = output_format
        if moderation:
            payload["moderation"] = moderation
        if output_format != "png" and output_compression not in (None, "", 0, "0"):
            payload["output_compression"] = int(output_compression)
        if bool(stream_images):
            payload["stream"] = True
            payload["partial_images"] = max(0, min(3, stream_partial_images))
        if int(payload.get("n", 1) or 1) <= 1:
            payload.pop("n", None)
        return payload

    def generate_image(
        self, prompt: str, file_path: Optional[str] = None, **kwargs
    ) -> Optional[str]:
        if not self.api_key:
            print("OpenAI GPT Image generation failed: missing OPENAI_API_KEY or api_key.")
            return None
        reference_image_path = str(kwargs.pop("reference_image_path", "") or "").strip()
        if reference_image_path:
            return self._generate_image_edit(prompt, reference_image_path, file_path, **kwargs)
        payload = self._payload(prompt, **kwargs)
        headers = {"Authorization": f"Bearer {self.api_key}"}
        try:
            response = requests.post(
                self.api_url,
                json=payload,
                headers=headers,
                timeout=self.timeout_s,
            )
            response.raise_for_status()
            data = response.json()
            image_data = self._first_image_bytes(data)
            if image_data is None:
                print("OpenAI image API returned no usable image payload.")
                return None
            if not file_path:
                file_path = os.path.join(os.getcwd(), "temp_openai_image.png")
            with open(file_path, "wb") as f:
                f.write(image_data)
            return os.path.abspath(file_path)
        except Exception as e:
            print(f"OpenAI GPT Image generation failed: {e}")
            return None

    def _generate_image_edit(
        self,
        prompt: str,
        reference_image_path: str,
        file_path: Optional[str] = None,
        **kwargs,
    ) -> Optional[str]:
        image_path = Path(reference_image_path).expanduser()
        if not image_path.is_file():
            print(f"OpenAI GPT Image edit failed: missing reference image {reference_image_path}")
            return None
        payload = self._payload(prompt, **kwargs)
        payload.pop("n", None)
        form = {
            "model": str(payload.get("model") or self.current_model or ""),
            "prompt": prompt,
            "size": str(payload.get("size") or "auto"),
            "output_format": str(payload.get("output_format") or "png"),
            "moderation": str(payload.get("moderation") or "auto"),
        }
        if payload.get("quality"):
            form["quality"] = str(payload["quality"])
        if payload.get("background"):
            form["background"] = str(payload["background"])
        if payload.get("output_compression") is not None:
            form["output_compression"] = str(payload["output_compression"])
        mime_type = mimetypes.guess_type(image_path.name)[0] or "image/png"
        headers = {"Authorization": f"Bearer {self.api_key}"}
        try:
            with image_path.open("rb") as handle:
                files = {"image[]": (image_path.name, handle, mime_type)}
                response = requests.post(
                    self.edit_api_url,
                    data=form,
                    files=files,
                    headers=headers,
                    timeout=self.timeout_s,
                )
            response.raise_for_status()
            data = response.json()
            image_data = self._first_image_bytes(data)
            if image_data is None:
                print("OpenAI image edit API returned no usable image payload.")
                return None
            if not file_path:
                file_path = os.path.join(os.getcwd(), "temp_openai_image.png")
            with open(file_path, "wb") as f:
                f.write(image_data)
            return os.path.abspath(file_path)
        except Exception as e:
            print(f"OpenAI GPT Image edit failed: {e}")
            return None
