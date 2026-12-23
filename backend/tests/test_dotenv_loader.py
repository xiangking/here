"""`.env` / `.env.local` loader tests.

``npm run backend:test`` discovers `backend/tests` with unittest, so these are
unittest cases (the originals were pytest functions in the removed `test/` tree).
"""

from __future__ import annotations

import os
import sys
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

_BACKEND_ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(_BACKEND_ROOT))

from infrastructure import dotenv  # noqa: E402


class DotenvParseTests(unittest.TestCase):
    def test_parse_quoted_value_drops_trailing_comment(self) -> None:
        """KEY="sk-abc"  # note 必须解析成 sk-abc，而不是带着引号和注释。"""
        key, value = dotenv.parse_dotenv_line('API_KEY="sk-abc"  # local override')

        self.assertEqual(key, "API_KEY")
        self.assertEqual(value, "sk-abc")

    def test_parse_unquoted_value_drops_trailing_comment(self) -> None:
        key, value = dotenv.parse_dotenv_line("API_KEY=sk-abc  # note")

        self.assertEqual((key, value), ("API_KEY", "sk-abc"))

    def test_parse_skips_comments_blank_lines_and_junk(self) -> None:
        for line in ("", "   ", "# comment", "  # indented comment", "NO_EQUALS_HERE", "=novalue"):
            self.assertIsNone(dotenv.parse_dotenv_line(line), line)

    def test_parse_accepts_export_prefix(self) -> None:
        self.assertEqual(
            dotenv.parse_dotenv_line("export API_KEY=sk-abc"),
            ("API_KEY", "sk-abc"),
        )


class _EnvFileFixture(unittest.TestCase):
    """Builds an isolated `<outer>/<project>` pair of directories."""

    def setUp(self) -> None:
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.outer = Path(tmp.name)
        self.project = self.outer / "backend"
        self.project.mkdir()

    def _isolate_env(self, **values: str) -> None:
        patcher = patch.dict(os.environ, dict(values), clear=True)
        patcher.start()
        self.addCleanup(patcher.stop)

    def _write(self, directory: Path, name: str, text: str, encoding: str = "utf-8") -> Path:
        path = directory / name
        path.write_text(text, encoding=encoding)
        return path

    def _load(self) -> tuple[Path, ...]:
        with patch.object(dotenv, "project_root", return_value=self.project):
            return dotenv.load_dotenv_files()


class DotenvLoaderTests(_EnvFileFixture):
    def test_local_env_overrides_shared_env_and_real_env_wins(self) -> None:
        """.env.local 应覆盖 .env，但真实环境变量优先级最高。"""
        self._write(self.project, ".env", "SHARED_KEY=from-env\nONLY_ENV=1\nREAL_KEY=from-env\n")
        self._write(self.project, ".env.local", "SHARED_KEY=from-local\n")
        self._isolate_env(REAL_KEY="from-process")

        self._load()

        self.assertEqual(os.environ["SHARED_KEY"], "from-local")
        self.assertEqual(os.environ["ONLY_ENV"], "1")
        self.assertEqual(os.environ["REAL_KEY"], "from-process")

    def test_utf8_bom_does_not_hide_first_key(self) -> None:
        """Windows 保存的带 BOM 文件，第一个 key 必须能被读到。"""
        self._write(self.project, ".env.local", "SILICONFLOW_API_KEY=sk-sf\n", encoding="utf-8-sig")
        self._isolate_env()

        self._load()

        self.assertEqual(os.environ["SILICONFLOW_API_KEY"], "sk-sf")

    def test_backend_root_env_files_override_repository_root(self) -> None:
        """外层仓库根的 .env 仍会被读取，但更靠近后端的 .env.local 覆盖它。"""
        self._write(self.outer, ".env", "SHARED_KEY=from-repo\nREPO_ONLY=1\n")
        self._write(self.project, ".env", "SHARED_KEY=from-backend\n")
        self._write(self.project, ".env.local", "SHARED_KEY=from-backend-local\n")
        self._isolate_env()

        self._load()

        self.assertEqual(os.environ["SHARED_KEY"], "from-backend-local")
        self.assertEqual(os.environ["REPO_ONLY"], "1")

    def test_missing_files_are_skipped(self) -> None:
        self._isolate_env()

        self.assertEqual(self._load(), ())

    def test_reports_only_existing_files(self) -> None:
        env_file = self._write(self.outer, ".env", "A=1\n")
        local_file = self._write(self.project, ".env.local", "B=2\n")
        self._isolate_env()

        loaded = self._load()

        self.assertEqual(set(loaded), {env_file, local_file})


if __name__ == "__main__":
    unittest.main()
