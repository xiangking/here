from __future__ import annotations

import os

from app.desktop import bootstrap


def _write(root, name, text, encoding="utf-8"):
    path = root / name
    path.write_text(text, encoding=encoding)
    return path


def test_parse_quoted_value_drops_trailing_comment():
    """KEY="sk-abc"  # note 必须解析成 sk-abc，而不是带着引号和注释。"""
    key, value = bootstrap._parse_dotenv_line('API_KEY="sk-abc"  # local override')

    assert key == "API_KEY"
    assert value == "sk-abc"


def test_parse_unquoted_value_drops_trailing_comment():
    key, value = bootstrap._parse_dotenv_line("API_KEY=sk-abc  # note")

    assert (key, value) == ("API_KEY", "sk-abc")


def test_local_env_overrides_shared_env(tmp_path, monkeypatch):
    """.env.local 应覆盖 .env，但真实环境变量优先级最高。"""
    _write(tmp_path, ".env", "SHARED_KEY=from-env\nONLY_ENV=1\nREAL_KEY=from-env\n")
    _write(tmp_path, ".env.local", "SHARED_KEY=from-local\n")
    monkeypatch.setattr(bootstrap, "project_root", tmp_path)
    monkeypatch.delenv("SHARED_KEY", raising=False)
    monkeypatch.delenv("ONLY_ENV", raising=False)
    monkeypatch.setenv("REAL_KEY", "from-process")

    bootstrap._load_dotenv_files()

    assert os.environ["SHARED_KEY"] == "from-local"
    assert os.environ["ONLY_ENV"] == "1"
    assert os.environ["REAL_KEY"] == "from-process"


def test_utf8_bom_does_not_hide_first_key(tmp_path, monkeypatch):
    """Windows 保存的带 BOM 文件，第一个 key 必须能被读到。"""
    _write(tmp_path, ".env.local", "SILICONFLOW_API_KEY=sk-sf\n", encoding="utf-8-sig")
    monkeypatch.setattr(bootstrap, "project_root", tmp_path)
    monkeypatch.delenv("SILICONFLOW_API_KEY", raising=False)

    bootstrap._load_dotenv_files()

    assert os.environ["SILICONFLOW_API_KEY"] == "sk-sf"
