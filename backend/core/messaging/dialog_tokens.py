"""Reserved names for structured agent replies."""

from __future__ import annotations

COT = "COT"
NARR = "NARR"
CHOICE = "CHOICE"
STAT = "STAT"
SCENE = "SCENE"
BGM = "bgm"
CG = "CG"


def normalize_character_name(name: str | None) -> str:
    """Normalize token casing while preserving character names."""
    s = (name or "").strip()
    if not s:
        return s
    low = s.casefold()
    ascii_to: dict[str, str] = {
        "choice": CHOICE,
        "narr": NARR,
        "stat": STAT,
        "scene": SCENE,
        "cot": COT,
        "bgm": BGM,
        "cg": CG,
    }
    if low in ascii_to:
        return ascii_to[low]
    return s


def match_cot_name(name: str) -> bool:
    return normalize_character_name(name) == COT


def match_bgm_name(name: str) -> bool:
    return normalize_character_name(name) == BGM


def match_cg_name(name: str) -> bool:
    return normalize_character_name(name) == CG


def match_choice_name(name: str) -> bool:
    return normalize_character_name(name) == CHOICE


def match_stat_name(name: str) -> bool:
    return normalize_character_name(name) == STAT


def match_scene_name(name: str) -> bool:
    return normalize_character_name(name) == SCENE
