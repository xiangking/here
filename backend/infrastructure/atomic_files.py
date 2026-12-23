"""Atomic replacement and rollback for short local file transactions."""
from contextlib import contextmanager
import os
from pathlib import Path
from tempfile import NamedTemporaryFile


def replace_bytes(path: Path, data: bytes) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    temp = NamedTemporaryFile(dir=path.parent, delete=False)
    try:
        with temp:
            temp.write(data)
        os.replace(temp.name, path)
    finally:
        Path(temp.name).unlink(missing_ok=True)


def replace_text(path: Path, text: str) -> None:
    replace_bytes(path, text.encode("utf-8"))


@contextmanager
def rollback_files(paths):
    before = {p: p.read_bytes() if p.exists() else None for p in paths}
    try:
        yield
    except Exception:
        for path, data in before.items():
            if data is None:
                path.unlink(missing_ok=True)
            elif not path.is_file() or path.read_bytes() != data:
                replace_bytes(path, data)
        raise
