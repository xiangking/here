"""Protect API credentials at rest using the OS-wrapped desktop key."""
from __future__ import annotations

from cryptography.fernet import Fernet, InvalidToken

_PREFIX = "here:encrypted:v1:"
_cipher: Fernet | None = None
_desktop = False


def initialize(key: str) -> None:
    global _cipher, _desktop
    _desktop = True
    _cipher = Fernet(key.encode("ascii")) if key else None


def transform(value, *, encrypt: bool, field: str = ""):
    if isinstance(value, dict):
        return {k: transform(v, encrypt=encrypt, field=str(k)) for k, v in value.items()}
    if isinstance(value, list):
        return [transform(v, encrypt=encrypt, field=field) for v in value]
    if not isinstance(value, str) or not value:
        return value
    if not field.lower().endswith(("api_key", "apikey", "token", "secret", "password", "access_key")):
        return value
    if encrypt:
        if _cipher:
            return _PREFIX + _cipher.encrypt(value.encode()).decode("ascii")
        if _desktop:
            raise ValueError("系统密钥库不可用，无法保存密钥。请先解锁密钥库。")
        return value
    if not value.startswith(_PREFIX):
        return value
    if not _cipher:
        raise ValueError("请通过已解锁密钥库的桌面端读取此配置。")
    try:
        return _cipher.decrypt(value[len(_PREFIX):].encode()).decode()
    except InvalidToken:
        raise ValueError("无法解密本地凭据，请检查系统密钥库和数据目录。") from None
