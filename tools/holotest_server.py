#!/usr/bin/env python3
"""Local Wi-Fi server for Holotest (Main iPad + Contestant iPads).

Serves static files from app/ with HTTP Range (206) support for iPadOS Safari
video playback, and coordinates live selection rounds and contestant responses
over lightweight JSON + Server-Sent Events (SSE) with zero external packages.
"""

from __future__ import annotations

import argparse
import http.server
import json
import mimetypes
import os
import queue
import re
import socket
import socketserver
import threading
import time
from pathlib import Path
from urllib.parse import parse_qs, urlparse

ROOT = Path(__file__).resolve().parent.parent
APP_DIR = ROOT / "app"
HOLOTEST_CHOICES = ("Speeder", "Stormtrooper", "Saber", "Starfighter")
VALID_MODES = ("idle", "holotest", "trivia", "serenity", "emotion")
ITEM_PREFIX_TO_CHOICE = {
    "speeder": "Speeder",
    "helmet": "Stormtrooper",
    "saber": "Saber",
    "starfighter": "Starfighter",
}
CORRECT_CREDITS = 100


def choice_for_item_id(item_id: str | None) -> str | None:
    if not item_id or not isinstance(item_id, str):
        return None
    prefix = re.sub(r"\d+$", "", item_id.strip().lower())
    return ITEM_PREFIX_TO_CHOICE.get(prefix)


class SessionHub:
    """Thread-safe coordinator for contestants, credits, Holotest, and Trivia rounds."""

    def __init__(self) -> None:
        self._lock = threading.Lock()
        self._subscribers: set[queue.Queue[str]] = set()
        self.mode: str = "idle"  # "idle" | "holotest" | "trivia"
        self.phase: str = "idle"  # "idle" | "wager" | "prompt" | "reveal"
        self.round_id: int = 1
        self.scored_round_id: int = 0
        self.choices: list[str] = list(HOLOTEST_CHOICES)
        self.responses: dict[str, str] = {}  # responder_key (contestantId or clientId) -> choice
        self.wagers: dict[str, int] = {}  # responder_key -> non-negative additional bet
        self.wager_locked: set[str] = set()  # responder_keys that locked in (including 0)
        self.serenity_config: dict = {}
        self.serenity_results: dict[str, dict] = {}
        self.emotion_config: dict = {}
        self.emotion_scores: dict[str, dict] = {}
        self.emotion_events: list[dict] = []
        self.contestants: dict[str, dict] = {}  # contestantId -> record
        self.client_links: dict[str, str] = {}  # clientId -> contestantId
        self._next_contestant_num: int = 1
        self.onboarding_complete: bool = False
        self.updated_at: float = time.time()

    def snapshot(self, client_id: str | None = None) -> dict:
        with self._lock:
            return self._snapshot_locked(client_id)

    def _sorted_contestants_locked(self) -> list[dict]:
        rows = list(self.contestants.values())
        rows.sort(key=lambda c: (-c["credits"], c["joinedAt"], c["name"].lower()))
        return [dict(r) for r in rows]

    def _leader_ids_locked(self) -> set[str]:
        if not self.contestants:
            return set()
        max_credits = max(c["credits"] for c in self.contestants.values())
        if max_credits <= 0:
            return set()
        return {cid for cid, c in self.contestants.items() if c["credits"] == max_credits}

    def _leader_bet_placed_locked(self) -> bool:
        leaders = self._leader_ids_locked()
        if not leaders:
            return False
        return any(self.wagers.get(cid, 0) > 0 for cid in leaders)

    def _sorted_serenity_results_locked(self) -> list[dict]:
        target_ms = float(self.serenity_config.get("targetMs", 10000) or 10000)
        rows = list(self.serenity_results.values())
        rows.sort(
            key=lambda r: (
                -float(r.get("totalScore", 0.0)),
                abs(float(r.get("elapsedMs", 0.0)) - target_ms),
                str(r.get("name", "")).lower(),
            )
        )
        return [dict(r) for r in rows]

    def _snapshot_locked(self, client_id: str | None = None) -> dict:
        data = {
            "mode": self.mode,
            "phase": self.phase,
            "roundId": self.round_id,
            "choices": list(self.choices),
            "responseCount": len(self.responses),
            "wagerCount": len(self.wager_locked),
            "activeBetsCount": sum(1 for v in self.wagers.values() if v > 0),
            "leaderBetPlaced": self._leader_bet_placed_locked(),
            "serenityConfig": dict(self.serenity_config),
            "serenityCount": len(self.serenity_results),
            "serenityResults": self._sorted_serenity_results_locked() if self.mode == "serenity" else [],
            "emotionConfig": dict(self.emotion_config),
            "emotionScores": sorted(
                self.emotion_scores.values(),
                key=lambda r: (-int(r.get("points", 0)), int(r.get("strikesDealt", 0)), str(r.get("name", "")).lower()),
            ) if self.mode == "emotion" else [],
            "emotionEvents": list(self.emotion_events[-10:]) if self.mode == "emotion" else [],
            "onboardingComplete": self.onboarding_complete,
            "contestants": self._sorted_contestants_locked(),
            "updatedAt": self.updated_at,
        }
        if client_id:
            cid = self.client_links.get(client_id)
            responder_key = cid if cid and cid in self.contestants else client_id
            data["hasResponded"] = responder_key in self.responses
            data["hasWagered"] = responder_key in self.wager_locked
            data["hasSerenitySubmitted"] = responder_key in self.serenity_results
            data["myWager"] = self.wagers.get(responder_key, 0)
            data["contestant"] = dict(self.contestants[cid]) if cid and cid in self.contestants else None
        return data

    def _find_by_name_locked(self, name: str) -> dict | None:
        target = name.casefold()
        for c in self.contestants.values():
            if c["name"].casefold() == target:
                return c
        return None

    def _create_contestant_locked(self, name: str, source: str = "host", avatar: str = "") -> dict:
        cid = f"c-{self._next_contestant_num}"
        self._next_contestant_num += 1
        record = {
            "id": cid,
            "name": name,
            "avatar": avatar,
            "credits": 0,
            "correct": 0,
            "joinedAt": time.time(),
            "source": source,
        }
        self.contestants[cid] = record
        return record

    def _clean_avatar(self, raw_avatar: str | None) -> str:
        val = str(raw_avatar or "").strip()
        if not val or len(val) > 160 or ".." in val:
            return ""
        return val

    def _clean_name(self, raw_name: str) -> str:
        name = re.sub(r"\s+", " ", str(raw_name or "").strip())
        if not name:
            raise ValueError("Contestant name is required")
        if len(name) > 32:
            name = name[:32].strip()
        return name

    def add_contestant(self, raw_name: str, raw_avatar: str | None = None) -> tuple[dict, dict]:
        name = self._clean_name(raw_name)
        avatar = self._clean_avatar(raw_avatar)
        with self._lock:
            existing = self._find_by_name_locked(name)
            if existing is not None:
                if avatar:
                    existing["avatar"] = avatar
                    self.updated_at = time.time()
                    snap = self._snapshot_locked()
                    self._broadcast_locked(snap)
                    return dict(existing), snap
                return dict(existing), self._snapshot_locked()
            record = self._create_contestant_locked(name, source="host", avatar=avatar)
            self.updated_at = time.time()
            snap = self._snapshot_locked()
            self._broadcast_locked(snap)
            return dict(record), snap

    def join_contestant(self, client_id: str, raw_name: str, raw_avatar: str | None = None) -> tuple[dict, dict]:
        if not client_id or len(client_id) > 128:
            raise ValueError("Invalid clientId")
        name = self._clean_name(raw_name)
        avatar = self._clean_avatar(raw_avatar)
        with self._lock:
            existing = self._find_by_name_locked(name)
            if existing is not None:
                record = existing
                if avatar:
                    record["avatar"] = avatar
            else:
                record = self._create_contestant_locked(name, source="pad", avatar=avatar)
            self.client_links[client_id] = record["id"]
            self.updated_at = time.time()
            self._broadcast_locked(self._snapshot_locked())
            return dict(record), self._snapshot_locked(client_id)

    def remove_contestant(self, contestant_id: str) -> dict:
        with self._lock:
            if contestant_id in self.contestants:
                del self.contestants[contestant_id]
                self.responses.pop(contestant_id, None)
                self.wagers.pop(contestant_id, None)
                self.wager_locked.discard(contestant_id)
                stale_clients = [k for k, v in self.client_links.items() if v == contestant_id]
                for k in stale_clients:
                    del self.client_links[k]
                if not self.contestants:
                    self.onboarding_complete = False
                self.updated_at = time.time()
                self._broadcast_locked(self._snapshot_locked())
            return self._snapshot_locked()

    def adjust_credits(self, contestant_id: str, delta: int) -> dict:
        if not isinstance(delta, int) or abs(delta) > 100000:
            raise ValueError("Invalid credit delta")
        with self._lock:
            record = self.contestants.get(contestant_id)
            if record is None:
                raise ValueError("Contestant not found")
            record["credits"] = max(0, record["credits"] + delta)
            self.updated_at = time.time()
            snap = self._snapshot_locked()
            self._broadcast_locked(snap)
            return snap

    def reset_credits(self) -> dict:
        with self._lock:
            for record in self.contestants.values():
                record["credits"] = 0
                record["correct"] = 0
            self.updated_at = time.time()
            snap = self._snapshot_locked()
            self._broadcast_locked(snap)
            return snap

    def clear_contestants(self) -> dict:
        with self._lock:
            self.contestants.clear()
            self.client_links.clear()
            self.responses.clear()
            self.wagers.clear()
            self.wager_locked.clear()
            self.onboarding_complete = False
            self.updated_at = time.time()
            snap = self._snapshot_locked()
            self._broadcast_locked(snap)
            return snap

    def set_onboarding_complete(self, complete: bool) -> dict:
        with self._lock:
            self.onboarding_complete = bool(complete)
            self.updated_at = time.time()
            snap = self._snapshot_locked()
            self._broadcast_locked(snap)
            return snap

    def update_from_main(
        self,
        phase: str,
        mode: str | None = None,
        choices: list[str] | None = None,
        round_id: int | None = None,
        reset: bool = False,
        item_id: str | None = None,
        correct_choice: str | None = None,
        serenity_config: dict | None = None,
        emotion_config: dict | None = None,
    ) -> dict:
        if phase not in ("idle", "wager", "prompt", "trial", "reveal"):
            raise ValueError(f"Invalid phase: {phase}")
        target_mode = mode if mode is not None else ("idle" if phase == "idle" else "holotest")
        if target_mode not in VALID_MODES:
            raise ValueError(f"Invalid mode: {target_mode}")

        cleaned_choices: list[str] | None = None
        if choices is not None:
            if not isinstance(choices, list) or not (2 <= len(choices) <= 6):
                raise ValueError("choices must be a list of 2 to 6 items")
            cleaned_choices = [str(c).strip() for c in choices]
            if any(not c or len(c) > 200 for c in cleaned_choices):
                raise ValueError("Invalid choice text")

        with self._lock:
            mode_changed = target_mode != self.mode and target_mode != "idle"
            entering_prompt_from_wager = (
                target_mode == "trivia" and self.mode == "trivia" and self.phase == "wager" and phase == "prompt"
            )
            choices_changed = (
                not entering_prompt_from_wager
                and cleaned_choices is not None
                and cleaned_choices != self.choices
            )
            new_round = reset or mode_changed or choices_changed or (round_id is not None and round_id != self.round_id)
            if target_mode == "emotion" and (new_round or phase == "prompt"):
                self.emotion_events.clear()
                self.emotion_scores = {
                    cid: {
                        "contestantId": cid,
                        "name": rec["name"],
                        "points": 0,
                        "earned": 0,
                        "strikesDealt": 0,
                        "hitsTaken": 0,
                        "lastHitAt": 0.0,
                        "lastHitBy": "",
                    }
                    for cid, rec in self.contestants.items()
                }
            if new_round:
                if round_id is not None and round_id > self.round_id:
                    self.round_id = round_id
                else:
                    self.round_id += 1
                self.responses.clear()
                self.wagers.clear()
                self.wager_locked.clear()
                self.serenity_results.clear()
            elif entering_prompt_from_wager:
                # Preserve wagers placed in the wager phase while opening answers for this round.
                self.responses.clear()

            if target_mode == "serenity" and isinstance(serenity_config, dict):
                self.serenity_config = dict(serenity_config)

            if phase == "reveal" and self.scored_round_id != self.round_id:
                if target_mode == "serenity":
                    self.scored_round_id = self.round_id
                    target_ms = float(self.serenity_config.get("targetMs", 10000) or 10000)
                    ranked = sorted(
                        self.serenity_results.items(),
                        key=lambda kv: (
                            -float(kv[1].get("totalScore", 0.0)),
                            abs(float(kv[1].get("elapsedMs", 0.0)) - target_ms),
                            str(kv[1].get("name", "")).lower(),
                        ),
                    )
                    prizes = (1000, 750, 500)
                    for idx, (responder_key, res) in enumerate(ranked):
                        award = prizes[idx] if idx < len(prizes) else 0
                        res["rank"] = idx + 1
                        res["awarded"] = award
                        if award > 0 and responder_key in self.contestants:
                            self.contestants[responder_key]["credits"] += award
                elif target_mode == "emotion":
                    self.scored_round_id = self.round_id
                    ranked = sorted(
                        self.emotion_scores.values(),
                        key=lambda r: (-int(r.get("points", 0)), int(r.get("strikesDealt", 0)), str(r.get("name", "")).lower()),
                    )
                    prizes = (100, 50)
                    for idx, rec in enumerate(ranked):
                        if idx >= len(prizes) or int(rec.get("points", 0)) <= 0:
                            break
                        cid = rec.get("contestantId")
                        if cid and cid in self.contestants:
                            self.contestants[cid]["credits"] += prizes[idx]
                            if idx == 0:
                                self.contestants[responder_key]["correct"] += 1
                else:
                    resolved_correct = (
                        correct_choice.strip()
                        if isinstance(correct_choice, str) and correct_choice.strip()
                        else choice_for_item_id(item_id)
                    )
                    if resolved_correct is not None:
                        self.scored_round_id = self.round_id
                        if target_mode == "trivia":
                            for cid, record in self.contestants.items():
                                bet = max(0, int(self.wagers.get(cid, 0)))
                                choice = self.responses.get(cid)
                                if choice == resolved_correct:
                                    record["credits"] += CORRECT_CREDITS + bet
                                    record["correct"] += 1
                                elif bet > 0:
                                    record["credits"] = max(0, record["credits"] - bet)
                        else:
                            for responder_key, choice in self.responses.items():
                                if choice == resolved_correct and responder_key in self.contestants:
                                    self.contestants[responder_key]["credits"] += CORRECT_CREDITS
                                    self.contestants[responder_key]["correct"] += 1

            self.mode = target_mode
            self.phase = phase
            if cleaned_choices is not None:
                self.choices = cleaned_choices
            elif target_mode == "holotest":
                self.choices = list(HOLOTEST_CHOICES)
            self.updated_at = time.time()
            snap = self._snapshot_locked()
            self._broadcast_locked(snap)
            return snap

    def submit_wager(self, client_id: str, round_id: int, amount: int) -> tuple[bool, dict]:
        if not client_id or len(client_id) > 128:
            raise ValueError("Invalid clientId")
        if not isinstance(amount, int) or amount < 0:
            raise ValueError("Wager amount must be a non-negative integer")
        with self._lock:
            if self.mode != "trivia" or self.phase != "wager" or round_id != self.round_id:
                return False, self._snapshot_locked(client_id)
            cid = self.client_links.get(client_id)
            responder_key = cid if cid and cid in self.contestants else client_id
            available = self.contestants[cid]["credits"] if cid and cid in self.contestants else 0
            clamped = min(amount, max(0, available))
            self.wagers[responder_key] = clamped
            self.wager_locked.add(responder_key)
            self.updated_at = time.time()
            self._broadcast_locked(self._snapshot_locked())
            return True, self._snapshot_locked(client_id)

    def submit_response(self, client_id: str, round_id: int, choice: str) -> tuple[bool, dict]:
        if not client_id or len(client_id) > 128:
            raise ValueError("Invalid clientId")
        with self._lock:
            if choice not in self.choices:
                raise ValueError(f"Invalid choice: {choice}")
            if self.phase != "prompt" or round_id != self.round_id:
                return False, self._snapshot_locked(client_id)
            cid = self.client_links.get(client_id)
            responder_key = cid if cid and cid in self.contestants else client_id
            if responder_key not in self.responses:
                self.responses[responder_key] = choice
                self.updated_at = time.time()
                self._broadcast_locked(self._snapshot_locked())
            return True, self._snapshot_locked(client_id)

    def submit_emotion_action(
        self,
        client_id: str,
        round_id: int,
        action: str,
        target_id: str | None = None,
    ) -> tuple[bool, dict]:
        cid_clean = client_id.strip()
        if not cid_clean:
            raise ValueError("Missing clientId")
        if action not in ("earn", "subtract"):
            raise ValueError("Invalid emotion action")
        with self._lock:
            if self.mode != "emotion" or self.phase != "trial" or round_id != self.round_id:
                return False, self._snapshot_locked(cid_clean)
            actor_id = self.client_links.get(cid_clean)
            if not actor_id or actor_id not in self.contestants:
                return False, self._snapshot_locked(cid_clean)
            if actor_id not in self.emotion_scores:
                self.emotion_scores[actor_id] = {
                    "contestantId": actor_id,
                    "name": self.contestants[actor_id]["name"],
                    "points": 0,
                    "earned": 0,
                    "strikesDealt": 0,
                    "hitsTaken": 0,
                    "lastHitAt": 0.0,
                    "lastHitBy": "",
                }
            actor_rec = self.emotion_scores[actor_id]
            now = time.time()
            if action == "earn":
                actor_rec["points"] += 10
                actor_rec["earned"] += 10
                self.emotion_events.append({
                    "type": "earn",
                    "actorId": actor_id,
                    "actorName": actor_rec["name"],
                    "amount": 10,
                    "ts": now,
                })
            else:
                if not target_id or target_id == actor_id or target_id not in self.contestants:
                    return False, self._snapshot_locked(cid_clean)
                if target_id not in self.emotion_scores:
                    self.emotion_scores[target_id] = {
                        "contestantId": target_id,
                        "name": self.contestants[target_id]["name"],
                        "points": 0,
                        "earned": 0,
                        "strikesDealt": 0,
                        "hitsTaken": 0,
                        "lastHitAt": 0.0,
                        "lastHitBy": "",
                    }
                target_rec = self.emotion_scores[target_id]
                target_rec["points"] = max(0, int(target_rec["points"]) - 10)
                target_rec["hitsTaken"] += 1
                target_rec["lastHitAt"] = now
                target_rec["lastHitBy"] = actor_rec["name"]
                actor_rec["strikesDealt"] += 1
                self.emotion_events.append({
                    "type": "subtract",
                    "actorId": actor_id,
                    "actorName": actor_rec["name"],
                    "targetId": target_id,
                    "targetName": target_rec["name"],
                    "amount": 10,
                    "ts": now,
                })
            if len(self.emotion_events) > 20:
                self.emotion_events = self.emotion_events[-20:]
            self.updated_at = now
            self._broadcast_locked(self._snapshot_locked())
            return True, self._snapshot_locked(cid_clean)

    def submit_serenity(
        self, client_id: str, round_id: int, elapsed_ms: float, steadiness: float
    ) -> tuple[bool, dict]:
        if not client_id or len(client_id) > 128:
            raise ValueError("Invalid clientId")
        with self._lock:
            if self.mode != "serenity" or self.phase != "prompt" or round_id != self.round_id:
                return False, self._snapshot_locked(client_id)
            cid = self.client_links.get(client_id)
            responder_key = cid if cid and cid in self.contestants else client_id
            if responder_key not in self.serenity_results:
                target_ms = max(1000.0, float(self.serenity_config.get("targetMs", 10000) or 10000))
                clamped_elapsed = max(0.0, min(600000.0, float(elapsed_ms)))
                error_ratio = abs(clamped_elapsed - target_ms) / target_ms
                time_acc = round(max(0.0, min(100.0, 100.0 * (1.0 - error_ratio))), 1)
                steady_score = round(max(0.0, min(100.0, float(steadiness))), 1)
                total_score = round((time_acc * 0.5) + (steady_score * 0.5), 1)
                display_name = self.contestants[cid]["name"] if cid and cid in self.contestants else "Padawan"
                self.serenity_results[responder_key] = {
                    "id": responder_key,
                    "name": display_name,
                    "elapsedMs": round(clamped_elapsed, 1),
                    "timeAccuracy": time_acc,
                    "steadiness": steady_score,
                    "totalScore": total_score,
                    "type": str(self.serenity_config.get("type", "closed")),
                    "rank": 0,
                    "awarded": 0,
                }
                self.updated_at = time.time()
                self._broadcast_locked(self._snapshot_locked())
            return True, self._snapshot_locked(client_id)

    def submit_emotion_action(
        self,
        client_id: str,
        round_id: int,
        action: str,
        target_id: str | None = None,
    ) -> tuple[bool, dict]:
        cid_clean = client_id.strip()
        if not cid_clean:
            raise ValueError("Missing clientId")
        if action not in ("earn", "subtract"):
            raise ValueError("Invalid emotion action")
        with self._lock:
            if self.mode != "emotion" or self.phase != "trial" or round_id != self.round_id:
                return False, self._snapshot_locked(cid_clean)
            actor_id = self.client_links.get(cid_clean)
            if not actor_id or actor_id not in self.contestants:
                return False, self._snapshot_locked(cid_clean)
            if actor_id not in self.emotion_scores:
                self.emotion_scores[actor_id] = {
                    "contestantId": actor_id,
                    "name": self.contestants[actor_id]["name"],
                    "points": 0,
                    "earned": 0,
                    "strikesDealt": 0,
                    "hitsTaken": 0,
                    "lastHitAt": 0.0,
                    "lastHitBy": "",
                }
            actor_rec = self.emotion_scores[actor_id]
            now = time.time()
            if action == "earn":
                actor_rec["points"] += 10
                actor_rec["earned"] += 10
                self.emotion_events.append({
                    "type": "earn",
                    "actorId": actor_id,
                    "actorName": actor_rec["name"],
                    "amount": 10,
                    "ts": now,
                })
            else:
                if not target_id or target_id == actor_id or target_id not in self.contestants:
                    return False, self._snapshot_locked(cid_clean)
                if target_id not in self.emotion_scores:
                    self.emotion_scores[target_id] = {
                        "contestantId": target_id,
                        "name": self.contestants[target_id]["name"],
                        "points": 0,
                        "earned": 0,
                        "strikesDealt": 0,
                        "hitsTaken": 0,
                        "lastHitAt": 0.0,
                        "lastHitBy": "",
                    }
                target_rec = self.emotion_scores[target_id]
                target_rec["points"] = max(0, int(target_rec["points"]) - 10)
                target_rec["hitsTaken"] += 1
                target_rec["lastHitAt"] = now
                target_rec["lastHitBy"] = actor_rec["name"]
                actor_rec["strikesDealt"] += 1
                self.emotion_events.append({
                    "type": "subtract",
                    "actorId": actor_id,
                    "actorName": actor_rec["name"],
                    "targetId": target_id,
                    "targetName": target_rec["name"],
                    "amount": 10,
                    "ts": now,
                })
            if len(self.emotion_events) > 20:
                self.emotion_events = self.emotion_events[-20:]
            self.updated_at = now
            self._broadcast_locked(self._snapshot_locked())
            return True, self._snapshot_locked(cid_clean)

    def subscribe(self) -> queue.Queue[str]:
        q: queue.Queue[str] = queue.Queue(maxsize=32)
        with self._lock:
            self._subscribers.add(q)
            q.put(json.dumps(self._snapshot_locked()))
        return q

    def unsubscribe(self, q: queue.Queue[str]) -> None:
        with self._lock:
            self._subscribers.discard(q)

    def _broadcast_locked(self, snap: dict) -> None:
        payload = json.dumps(snap)
        dead: list[queue.Queue[str]] = []
        for q in self._subscribers:
            try:
                q.put_nowait(payload)
            except queue.Full:
                dead.append(q)
        for q in dead:
            self._subscribers.discard(q)


HUB = SessionHub()


class HolotestHandler(http.server.SimpleHTTPRequestHandler):
    protocol_version = "HTTP/1.1"

    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(APP_DIR), **kwargs)

    def log_message(self, format: str, *args) -> None:
        # Keep logs concise.
        pass

    def _send_json(self, data: dict, status: int = 200) -> None:
        body = json.dumps(data).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Cache-Control", "no-store")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def _read_json(self) -> dict:
        length = int(self.headers.get("Content-Length", "0") or "0")
        if length <= 0 or length > 65536:
            return {}
        raw = self.rfile.read(length)
        return json.loads(raw.decode("utf-8"))

    def do_GET(self) -> None:
        parsed = urlparse(self.path)
        if parsed.path == "/api/state":
            qs = parse_qs(parsed.query)
            client_id = qs.get("clientId", [None])[0]
            self._send_json(HUB.snapshot(client_id))
            return

        if parsed.path == "/api/events":
            self._handle_sse()
            return

        self._serve_static_with_range()

    def do_POST(self) -> None:
        parsed = urlparse(self.path)
        try:
            body = self._read_json()
        except Exception:
            self._send_json({"error": "Invalid JSON"}, status=400)
            return

        if parsed.path == "/api/state":
            phase = body.get("phase", "idle")
            mode = body.get("mode")
            choices = body.get("choices")
            round_id = body.get("roundId")
            reset = bool(body.get("reset", False))
            item_id = body.get("itemId")
            correct_choice = body.get("correctChoice")
            serenity_config = body.get("serenityConfig")
            emotion_config = body.get("emotionConfig")
            try:
                snap = HUB.update_from_main(
                    phase=phase,
                    mode=mode,
                    choices=choices,
                    round_id=round_id,
                    reset=reset,
                    item_id=item_id,
                    correct_choice=correct_choice,
                    serenity_config=serenity_config,
                    emotion_config=emotion_config,
                )
            except ValueError as exc:
                self._send_json({"error": str(exc)}, status=400)
                return
            self._send_json(snap)
            return

        if parsed.path == "/api/wager":
            client_id = str(body.get("clientId", "")).strip()
            try:
                round_id = int(body.get("roundId", -1))
                amount = int(body.get("amount", 0))
                accepted, snap = HUB.submit_wager(client_id, round_id, amount)
            except (TypeError, ValueError) as exc:
                self._send_json({"error": str(exc)}, status=400)
                return
            self._send_json({"accepted": accepted, **snap}, status=200)
            return

        if parsed.path == "/api/respond":
            client_id = str(body.get("clientId", "")).strip()
            choice = str(body.get("choice", "")).strip()
            try:
                round_id = int(body.get("roundId", -1))
                accepted, snap = HUB.submit_response(client_id, round_id, choice)
            except (TypeError, ValueError) as exc:
                self._send_json({"error": str(exc)}, status=400)
                return
            self._send_json({"accepted": accepted, **snap}, status=200)
            return

        if parsed.path == "/api/serenity":
            client_id = str(body.get("clientId", "")).strip()
            try:
                round_id = int(body.get("roundId", -1))
                elapsed_ms = float(body.get("elapsedMs", 0))
                steadiness = float(body.get("steadiness", 0))
                accepted, snap = HUB.submit_serenity(client_id, round_id, elapsed_ms, steadiness)
            except (TypeError, ValueError) as exc:
                self._send_json({"error": str(exc)}, status=400)
                return
            self._send_json({"accepted": accepted, **snap}, status=200)
            return

        if parsed.path == "/api/emotion":
            client_id = str(body.get("clientId", "")).strip()
            action = str(body.get("action", "")).strip()
            target_id = body.get("targetId")
            try:
                round_id = int(body.get("roundId", -1))
                accepted, snap = HUB.submit_emotion_action(
                    client_id,
                    round_id,
                    action,
                    str(target_id).strip() if target_id else None,
                )
            except (TypeError, ValueError) as exc:
                self._send_json({"error": str(exc)}, status=400)
                return
            self._send_json({"accepted": accepted, **snap}, status=200)
            return

        if parsed.path == "/api/contestants/join":
            client_id = str(body.get("clientId", "")).strip()
            name = str(body.get("name", ""))
            avatar = body.get("avatar")
            try:
                contestant, snap = HUB.join_contestant(client_id, name, avatar)
            except ValueError as exc:
                self._send_json({"error": str(exc)}, status=400)
                return
            self._send_json({"contestant": contestant, **snap}, status=200)
            return

        if parsed.path == "/api/contestants":
            name = str(body.get("name", ""))
            avatar = body.get("avatar")
            try:
                contestant, snap = HUB.add_contestant(name, avatar)
            except ValueError as exc:
                self._send_json({"error": str(exc)}, status=400)
                return
            self._send_json({"contestant": contestant, **snap}, status=200)
            return

        if parsed.path == "/api/contestants/remove":
            contestant_id = str(body.get("id", "")).strip()
            snap = HUB.remove_contestant(contestant_id)
            self._send_json(snap, status=200)
            return

        if parsed.path == "/api/contestants/adjust":
            contestant_id = str(body.get("id", "")).strip()
            try:
                delta = int(body.get("delta", 0))
                snap = HUB.adjust_credits(contestant_id, delta)
            except (TypeError, ValueError) as exc:
                self._send_json({"error": str(exc)}, status=400)
                return
            self._send_json(snap, status=200)
            return

        if parsed.path == "/api/contestants/reset-credits":
            snap = HUB.reset_credits()
            self._send_json(snap, status=200)
            return

        if parsed.path == "/api/contestants/clear":
            snap = HUB.clear_contestants()
            self._send_json(snap, status=200)
            return

        if parsed.path == "/api/onboarding":
            complete = bool(body.get("complete", True))
            snap = HUB.set_onboarding_complete(complete)
            self._send_json(snap, status=200)
            return

        self._send_json({"error": "Not found"}, status=404)

    def _handle_sse(self) -> None:
        self.send_response(200)
        self.send_header("Content-Type", "text/event-stream; charset=utf-8")
        self.send_header("Cache-Control", "no-cache, no-store")
        self.send_header("Connection", "keep-alive")
        self.send_header("X-Accel-Buffering", "no")
        self.end_headers()

        q = HUB.subscribe()
        try:
            while True:
                try:
                    payload = q.get(timeout=15.0)
                    msg = f"data: {payload}\n\n".encode("utf-8")
                except queue.Empty:
                    msg = b": keepalive\n\n"
                self.wfile.write(msg)
                self.wfile.flush()
        except (BrokenPipeError, ConnectionResetError, OSError):
            pass
        finally:
            HUB.unsubscribe(q)

    def _serve_static_with_range(self) -> None:
        path = self.translate_path(self.path)
        if os.path.isdir(path):
            index_path = os.path.join(path, "index.html")
            if os.path.isfile(index_path):
                path = index_path
            else:
                self.send_error(404, "File not found")
                return

        if not os.path.isfile(path):
            self.send_error(404, "File not found")
            return

        ctype = self.guess_type(path)
        file_size = os.path.getsize(path)
        range_header = self.headers.get("Range")

        if range_header:
            match = re.match(r"bytes=(\d*)-(\d*)", range_header.strip())
            if not match:
                self.send_error(416, "Invalid Range")
                return
            start_s, end_s = match.groups()
            start = int(start_s) if start_s else 0
            end = int(end_s) if end_s else file_size - 1
            end = min(end, file_size - 1)
            if start > end or start >= file_size:
                self.send_response(416)
                self.send_header("Content-Range", f"bytes */{file_size}")
                self.send_header("Content-Length", "0")
                self.end_headers()
                return
            length = end - start + 1
            self.send_response(206)
            self.send_header("Content-Type", ctype)
            self.send_header("Accept-Ranges", "bytes")
            self.send_header("Content-Range", f"bytes {start}-{end}/{file_size}")
            self.send_header("Content-Length", str(length))
            self.end_headers()
            with open(path, "rb") as fh:
                fh.seek(start)
                remaining = length
                while remaining > 0:
                    chunk = fh.read(min(65536, remaining))
                    if not chunk:
                        break
                    self.wfile.write(chunk)
                    remaining -= len(chunk)
            return

        self.send_response(200)
        self.send_header("Content-Type", ctype)
        self.send_header("Accept-Ranges", "bytes")
        self.send_header("Content-Length", str(file_size))
        self.end_headers()
        with open(path, "rb") as fh:
            while True:
                chunk = fh.read(65536)
                if not chunk:
                    break
                self.wfile.write(chunk)


class ThreadingHTTPServer(socketserver.ThreadingMixIn, http.server.HTTPServer):
    daemon_threads = True
    allow_reuse_address = True


def detect_lan_ip() -> str:
    try:
        with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as s:
            s.connect(("8.8.8.8", 80))
            return s.getsockname()[0]
    except OSError:
        return "127.0.0.1"


def main() -> int:
    mimetypes.add_type("application/manifest+json", ".webmanifest")
    parser = argparse.ArgumentParser(description="Run the local Wi-Fi Holotest server for Main + Contestant iPads.")
    parser.add_argument("--host", default="0.0.0.0", help="Bind address (default: 0.0.0.0)")
    parser.add_argument("--port", type=int, default=8000, help="Port to listen on (default: 8000)")
    args = parser.parse_args()

    lan_ip = detect_lan_ip()
    server = ThreadingHTTPServer((args.host, args.port), HolotestHandler)
    print("Holotest local Wi-Fi server running:")
    print(f"  Main iPad:       http://{lan_ip}:{args.port}/")
    print(f"  Test of Knowledge: http://{lan_ip}:{args.port}/#/trivia")
    print(f"  Scoreboard:      http://{lan_ip}:{args.port}/#/scoreboard")
    print(f"  Contestant iPad: http://{lan_ip}:{args.port}/#/contestant")
    print(f"  Local preview:   http://localhost:{args.port}/")
    print("Press Ctrl+C to stop.")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nShutting down.")
    finally:
        server.server_close()
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
