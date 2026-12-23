from __future__ import annotations

from datetime import datetime
from typing import Any

from bridge import hooks
from bridge.deps import uuid
from contextlib import contextmanager
from internal_agent.session_store import SessionStore


@contextmanager
def history_store(self):
    with self.history_lock:
        store = SessionStore(self.memory.root)
        try:
            store.import_history(self.history_path, self.config)
            yield store
        finally:
            store.close()


def _history(self) -> list[dict[str, Any]]:
    with history_store(self) as store:
        return store.history()


def history_item(self, role: str, name: str, text: str, **extra: Any) -> dict[str, Any]:
    owner = extra.get("context_character_name") or self.config.resolve_active_character_name()
    character = self.config.get_character_by_name(owner)
    return {
        "id": uuid.uuid4().hex,
        "role": role,
        "character_name": name,
        "context_character_name": owner,
        "character_id": getattr(character, "character_id", owner),
        "text": text,
        "created_at": datetime.now().astimezone().isoformat(),
        **extra,
    }


def _append_history(self, role: str, name: str, text: str, **extra: Any) -> dict[str, Any]:
    with history_store(self) as store:
        item = history_item(self, role, name, text, **extra)
        store.append_history(item)
        return item


def clear_history(self) -> list[Any]:
    with self.history_lock:
        with history_store(self) as store:
            store.truncate_history(0)
        self.chat_generation += 1
        self.agent.reset_session()
    return []


def revert_history(self, payload: dict[str, Any]) -> dict[str, Any]:
    message_id = str(payload.get("user_message_id") or payload.get("id") or "").strip()
    with self.history_lock:
        history = self._history()
        target_index = -1
        if message_id:
            session = payload.get("realtime_session_id")
            matches = [
                index for index, item in enumerate(history)
                if item.get("id") == message_id and item.get("role") == "user"
                and (not session or item.get("realtime_session_id") == session)
            ]
            if len(matches) > 1:
                raise ValueError("消息编号重复，请重新打开历史记录并选择具体会话。")
            if matches:
                target_index = matches[0]
        elif payload.get("user_index") is not None:
            wanted = int(payload.get("user_index") or 0)
            user_indexes = [index for index, item in enumerate(history) if item.get("role") == "user"]
            if 0 <= wanted < len(user_indexes):
                target_index = user_indexes[wanted]
        if target_index < 0:
            raise ValueError("没有找到要回滚的用户消息。")
        reverted = history[:target_index]
        removed = history[target_index:]
        with history_store(self) as store:
            store.truncate_history(target_index, since=datetime.fromisoformat(removed[0]["created_at"]).timestamp())
        realtime_characters = sorted({
            item.get("character_id") or item["context_character_name"] for item in removed
            if item.get("voice_mode") == "realtime" and item.get("context_character_name")
        })
        self.chat_generation += 1
        self.agent.reset_session()
    display = next((item for item in reversed(reverted) if item.get("role") == "assistant"), None)
    hooks.event("history_reverted", {"history": reverted, "display": display})
    return {"history": reverted, "display": display, "realtime_characters": realtime_characters}
