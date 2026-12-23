from __future__ import annotations

import tempfile
import threading
import unittest
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import patch
import sys

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from bridge import history, hooks, realtime
from internal_agent.context import AgentMemoryStore, memory_slug
from internal_agent.session_store import SessionStore
from services.config.schema import ApiConfig, SystemConfig


class RealtimeBridgeTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.backend = self._make_backend("Alice")

    def _make_backend(self, character_name: str):
        character = SimpleNamespace(name=character_name, character_setting="A companion", visual_identity="", emotion_tags="", sprites=[])
        backend = SimpleNamespace(
            memory=AgentMemoryStore(self.temp.name), history_lock=threading.RLock(), chat_generation=0,
            history_path=Path(self.temp.name) / "history.json",
            agent=SimpleNamespace(reset_session=lambda: None),
            config=SimpleNamespace(
                resolve_active_character_name=lambda: character_name,
                get_character_by_name=lambda name: character if name == character_name else None,
            ),
        )
        backend._history = lambda: history._history(backend)
        backend._append_history = lambda *args, **kwargs: history._append_history(backend, *args, **kwargs)
        return backend

    def test_existing_config_defaults_to_classic_and_keeps_realtime_credentials(self):
        self.assertEqual(SystemConfig().voice_mode, "classic")
        config = ApiConfig.model_validate({"realtime_api_key": "fixture", "realtime_model": "custom-model"})
        self.assertEqual(config.model_dump()["realtime_api_key"], "fixture")
        self.assertEqual(config.model_dump()["realtime_model"], "custom-model")

    def test_memory_edits_reject_stale_and_ambiguous_updates(self):
        self.backend.memory.write_character_memories("Alice", ["likes tea", "likes tea"])
        context = realtime.realtime_context(self.backend, {})
        revision = context["documents"][1]["revision"]
        realtime.realtime_memory(self.backend, {"changes": [{"document": "memory", "append": "likes music", "expectedRevision": revision}]})
        with self.assertRaisesRegex(ValueError, "已更新"):
            realtime.realtime_memory(self.backend, {"changes": [{"document": "memory", "append": "stale", "expectedRevision": revision}]})
        with self.assertRaisesRegex(ValueError, "恰好匹配一次"):
            realtime.realtime_memory(self.backend, {"changes": [{"document": "memory", "edits": [{"old_text": "likes tea", "new_text": "likes coffee"}]}]})
        self.assertEqual(self.backend.memory.read_character_memories("Alice"), ["likes tea", "likes tea", "likes music"])

    def test_second_document_io_failure_rolls_back_first_write(self):
        memory = self.backend.memory
        memory.write_user_profile("Alice", ["original"])
        with patch.object(memory, "write_character_memories", side_effect=OSError("disk full")):
            with self.assertRaises(OSError):
                realtime.realtime_memory(self.backend, {"changes": [
                    {"document": "user", "append": "update"},
                    {"document": "memory", "append": "more"},
                ]})
        self.assertEqual(memory.read_user_profile("Alice"), ["original"])

    def test_repeated_event_ids_require_session_for_revert(self):
        for session in ("first", "second"):
            realtime.realtime_exchange(self.backend, {"session_id": session, "messages": [
                {"id": "same", "role": "user", "text": session},
            ]})
        with self.assertRaisesRegex(ValueError, "重复"):
            history.revert_history(self.backend, {"user_message_id": "same"})
        with patch.object(hooks, "event", create=True):
            history.revert_history(self.backend, {"user_message_id": "same", "realtime_session_id": "second"})
        self.assertEqual([m["text"] for m in self.backend._history()], ["first"])

    def test_batch_failure_leaves_both_documents_unchanged(self):
        self.backend.memory.write_user_profile("Alice", ["short replies"])
        with self.assertRaises(ValueError):
            realtime.realtime_memory(self.backend, {"changes": [
                {"document": "user", "append": "call me Sam"},
                {"document": "memory", "edits": [{"old_text": "missing", "new_text": "bad"}]},
            ]})
        self.assertEqual(self.backend.memory.read_user_profile("Alice"), ["short replies"])

    def test_exchange_is_deduplicated_and_searchable_with_character_scope(self):
        payload = {"character_name": "Alice", "session_id": "realtime-fixture", "messages": [
            {"id": "voice:user:turn-1", "role": "user", "content": "jasmine tea"},
            {"id": "voice:assistant:response-1", "role": "assistant", "content": "I remember jasmine tea."},
        ]}
        realtime.realtime_exchange(self.backend, payload)
        realtime.realtime_exchange(self.backend, payload)
        items = self.backend._history()
        self.assertEqual(len(items), 2)
        # The Gateway message id is the history id, so the renderer can revert
        # the same item it rendered from transcript.final events.
        self.assertEqual([item["id"] for item in items], ["voice:user:turn-1", "voice:assistant:response-1"])
        store = SessionStore(self.backend.memory.root)
        try:
            self.assertEqual(store.db_path, self.backend.memory.root / "state.db")
            self.assertEqual(len(store.get_messages_as_conversation("realtime-fixture")), 2)
            self.assertTrue(store.search_messages("jasmine", character_name=memory_slug("Alice")))
            self.assertFalse(store.search_messages("jasmine", character_name=memory_slug("Bob")))
            self.assertEqual(store.get_session("realtime-fixture")["character_name"], memory_slug("Alice"))
        finally:
            store._conn.close()
        self.assertIn("jasmine tea", realtime.realtime_context(self.backend, {})["recent_conversation"])

    def test_realtime_session_uses_shared_database_and_normalized_character_scope(self):
        backend = self._make_backend("Alice A")
        realtime.realtime_exchange(backend, {
            "character_name": "Alice A", "session_id": "realtime-scope",
            "messages": [{"id": "voice:user:scope-turn", "role": "user", "content": "shared memory"}],
        })
        store = SessionStore(backend.memory.root)
        try:
            self.assertEqual(
                store.get_session("realtime-scope")["character_name"],
                memory_slug("Alice A"),
            )
            self.assertTrue(store.search_messages("shared", character_name=memory_slug("Alice A")))
        finally:
            store._conn.close()
        # Desktop chat and the memory dreamer read this same database.
        self.assertFalse((backend.memory.agent_home("Alice A") / "state.db").exists())

    def test_realtime_history_item_can_be_reverted_by_frontend_id(self):
        realtime.realtime_exchange(self.backend, {
            "character_name": "Alice", "session_id": "realtime-revert",
            "messages": [
                {"id": "voice:user:u1", "role": "user", "content": "first"},
                {"id": "voice:assistant:a1", "role": "assistant", "content": "first reply"},
                {"id": "voice:user:u2", "role": "user", "content": "second"},
                {"id": "voice:assistant:a2", "role": "assistant", "content": "second reply"},
            ],
        })
        with patch.object(hooks, "event", create=True):
            with self.assertRaisesRegex(ValueError, "没有找到"):
                history.revert_history(self.backend, {"user_message_id": "missing"})
            self.assertEqual(len(self.backend._history()), 4)
            result = history.revert_history(self.backend, {"user_message_id": "voice:user:u2"})
        self.assertEqual([item["id"] for item in result["history"]], ["voice:user:u1", "voice:assistant:a1"])
        self.assertEqual(result["realtime_characters"], ["Alice"])
        store = SessionStore(self.backend.memory.root)
        self.addCleanup(store._conn.close)
        self.assertEqual(store.get_session("realtime-revert")["message_count"], 2)
        self.assertTrue(store.search_messages("first"))
        self.assertFalse(store.search_messages("second"))

    def test_clear_removes_realtime_records_and_preserves_classic_sessions(self):
        backend = self._make_backend("Alice A")
        store = SessionStore(backend.memory.root)
        self.addCleanup(store._conn.close)
        store.append_message("classic", {"role": "user", "content": "keep classic"})
        realtime.realtime_exchange(backend, {
            "session_id": "new-realtime",
            "messages": [{"id": "voice:user:new", "role": "user", "content": "new jasmine"}],
        })
        history.clear_history(backend)
        self.assertEqual(backend._history(), [])
        self.assertFalse(store.search_messages("jasmine"))
        self.assertIsNone(store.get_session("new-realtime"))
        self.assertTrue(store.search_messages("classic"))

    def test_failed_exchange_rolls_back_history_and_allows_retry(self):
        payload = {"session_id": "failure", "messages": [
            {"id": "turn", "role": "user", "text": "tea"},
            {"id": "reply", "role": "assistant", "text": "coffee"},
        ]}
        append = SessionStore._append_message_uncommitted

        def fail_second(store, sid, message):
            if message["role"] == "assistant":
                raise OSError("disk full")
            append(store, sid, message)

        with patch.object(SessionStore, "_append_message_uncommitted", fail_second):
            with self.assertRaises(OSError):
                realtime.realtime_exchange(self.backend, payload)
        self.assertEqual(self.backend._history(), [])
        store = SessionStore(self.backend.memory.root)
        self.addCleanup(store.close)
        self.assertIsNone(store.get_session("failure"))
        realtime.realtime_exchange(self.backend, payload)
        realtime.realtime_exchange(self.backend, payload)
        self.assertEqual(len(self.backend._history()), 2)
        self.assertEqual(store.get_session("failure")["message_count"], 2)
        with self.assertRaises(ValueError):
            realtime.realtime_exchange(self._make_backend("Bob"), payload)

    def test_initial_import_does_not_replay_after_clear(self):
        self.backend.history_path.write_text('[{"id":"saved","character_name":"Alice","text":"tea"}]')
        self.assertEqual(self.backend._history()[0]["text"], "tea")
        self.assertTrue(self.backend.history_path.with_suffix(".json.imported").is_file())
        history.clear_history(self.backend)
        self.assertEqual(self.backend._history(), [])

    def test_unknown_character_cannot_read_or_write_memory(self):
        with self.assertRaises(ValueError):
            realtime.realtime_context(self.backend, {"character_name": "Bob"})


if __name__ == "__main__":
    unittest.main()
