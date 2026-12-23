"""Resolve shared provider credentials only for their intended endpoints."""
from __future__ import annotations

import os
from urllib.parse import urlsplit

_VENDOR_KEYS = {
    "api.openai.com": "OPENAI_API_KEY",
    "api.siliconflow.cn": "SILICONFLOW_API_KEY",
    "api.siliconflow.com": "SILICONFLOW_API_KEY",
}
_IMAGE_KEYS = {
    "api.novamailio.com": "NOVAMAILIO_API_KEY",
    "api.grok.com": "XAI_API_KEY",
    "api.x.ai": "XAI_API_KEY",
    "openrouter.ai": "OPENROUTER_API_KEY",
    "fal.run": "FAL_KEY",
    "generativelanguage.googleapis.com": "GEMINI_API_KEY",
}


def vendor_key_name(url: str, *, include_image_key: bool = False) -> str:
    try:
        parsed = urlsplit(url)
        if parsed.scheme != "https" or parsed.username is not None or parsed.port not in (None, 443):
            return ""
        if include_image_key and parsed.hostname in _IMAGE_KEYS:
            return _IMAGE_KEYS[parsed.hostname]
        return _VENDOR_KEYS.get(parsed.hostname or "", "")
    except ValueError:
        return ""


def env_key_for_url(url: str, name: str = "") -> str:
    """Allow custom profile variables, but scope shared vendor keys to the vendor."""
    image_key = name.upper() in _IMAGE_KEYS.values() or name.upper() == "GOOGLE_API_KEY"
    vendor = vendor_key_name(url, include_image_key=image_key)
    if vendor == "GEMINI_API_KEY" and name.upper() == "GOOGLE_API_KEY":
        vendor = "GOOGLE_API_KEY"
    if name and (image_key or name.upper() in _VENDOR_KEYS.values()) and name.upper() != vendor:
        return ""
    variable = name or vendor
    return os.environ.get(variable, "").strip() if variable else ""
