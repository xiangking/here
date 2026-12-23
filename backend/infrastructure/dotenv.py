"""Load `.env` / `.env.local` into `os.environ` for the headless backend.

The Qt desktop entry used to do this in `app/desktop/bootstrap.py`. That entry
was removed when the desktop shell moved to Electron, so the loader lives next
to the other filesystem helpers and runs from `bridge.runtime.init_backend`,
right after `install_user_python_packages_path()` and before `seed_defaults()`
/ `ConfigManager()` -- the same position the Qt entry used, which keeps the
previous behaviour (user site-packages and `.env` values visible to config
parsing).

Priority, highest first:

1. variables already present in the real process environment (never overwritten)
2. `<project root>/.env.local`   (backend/ in development, the app root when packaged)
3. `<project root>/.env`
4. `<outer root>/.env.local`     (repository root in development, next to `.env.example`)
5. `<outer root>/.env`

So `.env.local` always wins over `.env` inside one directory, and the directory
closest to the running backend wins over the outer repository root. Keys are
applied in file order and the last writer wins, which is why the files are read
from the outermost directory inwards.
"""

from __future__ import annotations

import os
from pathlib import Path

from infrastructure.paths import project_root

ENV_FILE_NAMES: tuple[str, ...] = (".env", ".env.local")


def parse_dotenv_line(line: str) -> tuple[str, str] | None:
    """Parse one `KEY=VALUE` line; blank lines, comments and junk return None."""
    stripped = line.strip()
    if not stripped or stripped.startswith("#"):
        return None
    if stripped.startswith("export "):
        stripped = stripped[len("export ") :].lstrip()
    key, sep, value = stripped.partition("=")
    if not sep:
        return None
    key = key.strip()
    if not key or not (key[0].isalpha() or key[0] == "_"):
        return None
    if not all(ch.isalnum() or ch == "_" for ch in key):
        return None
    value = value.strip()
    if value[:1] in ("'", '"'):
        # Quoted values end at the matching quote; anything after it is a comment.
        # Stripping quotes only when they wrap the whole string would leave
        # `KEY="sk-1"  # note` with the quote characters inside the key value.
        quote = value[0]
        end = value.find(quote, 1)
        if end != -1:
            inner = value[1:end]
            value = (
                inner.replace("\\n", "\n").replace('\\"', '"') if quote == '"' else inner
            )
        else:
            value = value[1:].rstrip()
    else:
        hash_idx = value.find(" #")
        if hash_idx != -1:
            value = value[:hash_idx].rstrip()
    return key, value


def dotenv_search_dirs() -> tuple[Path, ...]:
    """Directories searched for env files, outermost first."""
    root = Path(project_root())
    outer = root.parent
    if outer == root:
        return (root,)
    return (outer, root)


def dotenv_file_candidates() -> tuple[Path, ...]:
    return tuple(
        directory / name for directory in dotenv_search_dirs() for name in ENV_FILE_NAMES
    )


def load_dotenv_files(files: tuple[Path, ...] | None = None) -> tuple[Path, ...]:
    """Merge env files into `os.environ` and return the files that existed.

    Real environment variables always win; a key already set by an earlier file
    is overwritten by a later (higher priority) file.
    """
    candidates = dotenv_file_candidates() if files is None else tuple(Path(f) for f in files)
    preset_keys = set(os.environ)
    loaded: list[Path] = []
    for path in candidates:
        try:
            # utf-8-sig eats a BOM, otherwise the first key keeps "\ufeff" and is ignored.
            text = path.read_text(encoding="utf-8-sig")
        except (OSError, UnicodeDecodeError):
            continue
        loaded.append(path)
        for line in text.splitlines():
            parsed = parse_dotenv_line(line)
            if parsed is None:
                continue
            key, value = parsed
            if key in preset_keys:
                continue
            os.environ[key] = value
    return tuple(loaded)
