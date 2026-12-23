"""Resolve shared provider credentials only for their intended endpoints."""
from __future__ import annotations

import os
from urllib.parse import urlsplit

_VENDOR_KEYS = {
    "api.openai.com": "OPENAI_API_KEY",
    "api.siliconflow.cn": "SILICONFLOW_API_KEY",
    "api.siliconflow.com": "SILICONFLOW_API_KEY",
}


def vendor_key_name(url: str) -> str:
    try:
        parsed = urlsplit(url)
        if parsed.scheme != "https" or parsed.username is not None or parsed.port not in (None, 443):
            return ""
        return _VENDOR_KEYS.get(parsed.hostname or "", "")
    except ValueError:
        return ""


def env_key_for_url(url: str, name: str = "") -> str:
    """Allow custom profile variables, but scope shared vendor keys to the vendor."""
    vendor = vendor_key_name(url)
    if name and name.upper() in _VENDOR_KEYS.values() and name.upper() != vendor:
        return ""
    variable = name or vendor
    return os.environ.get(variable, "").strip() if variable else ""
