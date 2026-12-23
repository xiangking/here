from __future__ import annotations

import hashlib
from typing import Any

from internal_agent.context import memory_lock
from infrastructure.atomic_files import rollback_files
from bridge.history import history_item, history_store

DELIMITER = "\n§\n"


def _character(self, payload: dict[str, Any]):
    name = str(payload.get("character_name") or self.config.resolve_active_character_name())
    character = self.config.get_character_by_name(name)
    if character is None or (payload.get("character_id") and payload["character_id"] != character.character_id):
        raise ValueError("实时会话的角色不存在。")
    return character


def _documents(self, name: str) -> list[dict[str, Any]]:
    result = []
    for scope, entries in (
        ("user", self.memory.read_user_profile(name)),
        ("memory", self.memory.read_character_memories(name)),
    ):
        content = DELIMITER.join(entries)
        result.append({
            "id": f"{scope}_document", "scope": scope, "content": content,
            "format": "text", "editable": True,
            "revision": hashlib.sha256(content.encode()).hexdigest(),
        })
    return result


def realtime_context(self, payload: dict[str, Any]) -> dict[str, Any]:
    character = _character(self, payload)
    with self.history_lock, memory_lock:
        documents = _documents(self, character.name)
        recent = [item for item in self._history() if (
            item["character_id"] == getattr(character, "character_id", character.name)
            if item.get("character_id") else
            (item.get("context_character_name") or item.get("character_name")) == character.name
        )][-20:]
    return {
        "character_name": character.name,
        "character_id": getattr(character, "character_id", character.name),
        "assistant": self.memory.render_character_soul(character) + (
            "\n\n使用自然的口语与用户实时交流，只说实际要说的话。"
            "不要输出角色对话 JSON、立绘标签或动作旁白。"
        ),
        "documents": documents,
        "recent_conversation": "\n".join(f'{item["character_name"]}: {item["text"]}' for item in recent)[-6000:],
    }


def realtime_memory(self, payload: dict[str, Any]) -> dict[str, Any]:
    name = _character(self, payload).name
    changes = payload.get("changes")
    if not isinstance(changes, list) or not 1 <= len(changes) <= 2:
        raise ValueError("需要提供 user 或 memory 的记忆修改。")
    # Serialize UI and realtime edits, and validate the entire batch before writing.
    with self.history_lock, memory_lock:
        documents = {item["scope"]: item for item in _documents(self, name)}
        prepared: dict[str, str] = {}
        for change in changes:
            scope = change.get("document")
            if scope not in documents or scope in prepared:
                raise ValueError("记忆文档必须是唯一的 user 或 memory。")
            document = documents[scope]
            revision = change.get("expectedRevision")
            if revision and revision != document["revision"]:
                raise ValueError("记忆已更新，请重新读取后再修改。")
            content = document["content"]
            edits = change.get("edits") or []
            if not isinstance(edits, list) or len(edits) > 20:
                raise ValueError("记忆修改数量超过限制。")
            for edit in edits:
                old = str(edit.get("old_text") or "")
                if not old or content.count(old) != 1:
                    raise ValueError("记忆原文必须恰好匹配一次。")
                content = content.replace(old, str(edit.get("new_text") or ""), 1)
            append = str(change.get("append") or "").strip()
            if append:
                content = f"{content}{DELIMITER if content else ''}{append}"
            if len(content) > 64000:
                raise ValueError("记忆文档超过长度限制。")
            prepared[scope] = content.strip()
        changed = sum(content != documents[scope]["content"] for scope, content in prepared.items())
        paths = [self.memory.user_path(name) if scope == "user" else self.memory.character_path(name)
                 for scope in prepared]
        with rollback_files(paths):
            for scope, content in prepared.items():
                write = self.memory.write_user_profile if scope == "user" else self.memory.write_character_memories
                write(name, [part.strip() for part in content.split(DELIMITER) if part.strip()])
        return {"changed": changed, "documents": _documents(self, name)}


def realtime_exchange(self, payload: dict[str, Any]) -> dict[str, Any]:
    name = _character(self, payload).name
    session_id = str(payload.get("session_id") or "").strip()
    messages = payload.get("messages") or []
    if not session_id or len(session_id) > 200 or not isinstance(messages, list):
        raise ValueError("实时会话记录无效。")
    with history_store(self) as store:
        items = []
        for index, message in enumerate(messages[:100]):
            role = message.get("role")
            text = str(message.get("text") or message.get("content") or "").strip()[:16000]
            if role not in {"user", "assistant"} or not text:
                continue
            event_id = str(message.get("id") or "").strip()[:300] or f"{session_id}:{index}"
            items.append(history_item(
                self, role, name if role == "assistant" else "你", text,
                id=event_id, context_character_name=name, voice_mode="realtime",
                realtime_event_id=event_id, realtime_session_id=session_id,
            ))
        if items:
            store.record_exchange(session_id, self.memory.key(name), items)
        return {"history": store.history()}
