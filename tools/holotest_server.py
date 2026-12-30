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
AVATAR_CHOICES_PATH = APP_DIR / "media" / "avatars" / "choices.json"
CANTINA_SCENES_PATH = APP_DIR / "media" / "cantina" / "scenes.json"
AVATAR_PROMPTS_DIR = ROOT / "tools" / "prompts" / "avatar-transitions"
AVATAR_ACTION_PROMPTS_DIR = ROOT / "tools" / "prompts" / "avatar-actions"
AVATAR_VIDEOS_DIR = APP_DIR / "media" / "avatar-videos"
AVATAR_VIDEO_MANIFEST = AVATAR_VIDEOS_DIR / "manifest.json"
HOLOTEST_CHOICES = ("Speeder", "Stormtrooper", "Saber", "Starfighter")
VALID_MODES = ("idle", "holotest", "cantina", "scoreboard", "trivia", "serenity", "emotion", "auction")
ITEM_PREFIX_TO_CHOICE = {
    "speeder": "Speeder",
    "helmet": "Stormtrooper",
    "saber": "Saber",
    "starfighter": "Starfighter",
}
HOLOTEST_CREDITS = 10000
TRIVIA_BASE_CREDITS = 1000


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
        self.response_times: dict[str, float] = {}
        self.prompt_started_at: float | None = None
        self.wagers: dict[str, int] = {}  # responder_key -> non-negative additional bet
        self.wager_locked: set[str] = set()  # responder_keys that locked in (including 0)
        self.serenity_config: dict = {}
        self.serenity_results: dict[str, dict] = {}
        self.cantina_config: dict = {}
        self.cantina_tapped: set[str] = set()
        self.cantina_hit_order: list[str] = []
        self.cantina_hits: list[dict] = []
        self.emotion_config: dict = {}
        self.emotion_scores: dict[str, dict] = {}
        self.emotion_events: list[dict] = []
        self.emotion_choices: dict[str, dict] = {}
        self.emotion_no_steal_streak: int = 0
        self.emotion_forced_reveal_at: float = 0.0
        self.emotion_forced_actor_id: str = ""
        self.emotion_forced_target_name: str = ""
        self.contestants: dict[str, dict] = {}  # contestantId -> record
        self.client_links: dict[str, str] = {}  # clientId -> contestantId
        self._next_contestant_num: int = 1
        self.onboarding_complete: bool = False
        self.auction_active: bool = False
        self.auction_item: str = "Prize Auction"
        self.auction_current_bid: int = 0
        self.auction_min_increment: int = 100
        self.auction_high_bidder_id: str = ""
        self.auction_high_bidder_name: str = ""
        self.auction_high_bidder_avatar: str = ""
        self.auction_sold_seq: int = 0
        self.auction_last_sold: dict | None = None
        self.avatar_events: list[dict] = []
        self._next_avatar_event_id: int = 1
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

    def _bet_difficulty_locked(self) -> str | None:
        if len(self.contestants) < 2 or not self.wagers:
            return None
        positive_wagers = {cid: w for cid, w in self.wagers.items() if w > 0}
        if not positive_wagers:
            return None
        credits_list = [c["credits"] for c in self.contestants.values()]
        max_credits = max(credits_list)
        min_credits = min(credits_list)
        if max_credits <= min_credits:
            return None
        max_wager = max(positive_wagers.values())
        top_bettors = {cid for cid, w in positive_wagers.items() if w == max_wager}
        leaders = {cid for cid, c in self.contestants.items() if c["credits"] == max_credits}
        if leaders & top_bettors:
            return "difficult"
        lowest = {cid for cid, c in self.contestants.items() if c["credits"] == min_credits}
        if lowest & top_bettors:
            return "easy"
        return None

    def _sorted_serenity_results_locked(self) -> list[dict]:
        target_ms = float(self.serenity_config.get("targetMs", 10000) or 10000)
        rows = list(self.serenity_results.values())
        rows.sort(
            key=lambda r: (
                abs(float(r.get("elapsedMs", 0.0)) - target_ms),
                -float(r.get("totalScore", 0.0)),
                str(r.get("name", "")).lower(),
            )
        )
        return [dict(r) for r in rows]

    def _snapshot_locked(self, client_id: str | None = None) -> dict:
        data = {
            "lanHost": f"{socket.gethostname().split('.')[0]}.local",
            "mode": self.mode,
            "phase": self.phase,
            "roundId": self.round_id,
            "choices": list(self.choices),
            "responseCount": len(self.responses),
            "wagerCount": len(self.wager_locked),
            "activeBetsCount": sum(1 for v in self.wagers.values() if v > 0),
            "wagers": {k: v for k, v in self.wagers.items() if v > 0},
            "leaderBetPlaced": self._leader_bet_placed_locked(),
            "betDifficulty": self._bet_difficulty_locked(),
            "serenityConfig": dict(self.serenity_config),
            "serenityCount": len(self.serenity_results),
            "cantinaConfig": dict(self.cantina_config),
            "cantinaTapCount": len(self.cantina_tapped),
            "cantinaHits": [
                {k: v for k, v in h.items() if not k.startswith("_")}
                for h in self.cantina_hits
            ],
            "serenityResults": self._sorted_serenity_results_locked() if self.mode == "serenity" else [],
            "emotionConfig": dict(self.emotion_config),
            "emotionScores": sorted(
                self.emotion_scores.values(),
                key=lambda r: (-int(r.get("points", 0)), int(r.get("strikesDealt", 0)), str(r.get("name", "")).lower()),
            ) if self.mode == "emotion" else [],
            "emotionEvents": list(self.emotion_events[-10:]) if self.mode == "emotion" else [],
            "emotionChoiceCount": len(self.emotion_choices) if self.mode == "emotion" else 0,
            "emotionNoStealStreak": self.emotion_no_steal_streak if self.mode == "emotion" else 0,
            "emotionForcedRevealAt": self.emotion_forced_reveal_at if self.mode == "emotion" else 0.0,
            "emotionForcedActorId": self.emotion_forced_actor_id if self.mode == "emotion" else "",
            "emotionForcedTargetName": self.emotion_forced_target_name if self.mode == "emotion" else "",
            "onboardingComplete": self.onboarding_complete,
            "auction": {
                "active": self.auction_active,
                "item": self.auction_item,
                "currentBid": self.auction_current_bid,
                "minIncrement": self.effective_auction_increment(),
                "highBidderId": self.auction_high_bidder_id,
                "highBidderName": self.auction_high_bidder_name,
                "highBidderAvatar": self.auction_high_bidder_avatar,
                "soldSeq": self.auction_sold_seq,
                "lastSold": dict(self.auction_last_sold) if self.auction_last_sold else None,
            },
            "contestants": self._sorted_contestants_locked(),
            "avatarEvents": [dict(event) for event in self.avatar_events[-50:]],
            "updatedAt": self.updated_at,
        }
        if client_id:
            cid = self.client_links.get(client_id)
            responder_key = cid if cid and cid in self.contestants else client_id
            data["hasResponded"] = responder_key in self.responses
            data["hasWagered"] = responder_key in self.wager_locked
            data["hasSerenitySubmitted"] = responder_key in self.serenity_results
            data["hasCantinaTapped"] = responder_key in self.cantina_tapped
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
            "credits": 10000,
            "correct": 0,
            "streak": 0,
            "bestStreak": 0,
            "lastDelta": 0,
            "lastResult": "",
            "lastWager": 0,
            "resultRoundId": 0,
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

    def announce_avatar(self, client_id: str) -> dict:
        if not client_id or len(client_id) > 128:
            raise ValueError("Invalid clientId")
        with self._lock:
            contestant_id = self.client_links.get(client_id)
            record = self.contestants.get(contestant_id or "")
            if record is None or not record.get("avatar"):
                raise ValueError("Contestant avatar not found")
            event = {
                "id": self._next_avatar_event_id,
                "contestant": dict(record),
                "createdAt": time.time(),
            }
            self._next_avatar_event_id += 1
            self.avatar_events.append(event)
            self.avatar_events = self.avatar_events[-50:]
            self.updated_at = time.time()
            snap = self._snapshot_locked(client_id)
            self._broadcast_locked(self._snapshot_locked())
            return snap

    def remove_contestant(self, contestant_id: str) -> dict:
        with self._lock:
            if contestant_id in self.contestants:
                del self.contestants[contestant_id]
                self.responses.pop(contestant_id, None)
                self.response_times.pop(contestant_id, None)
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
        if isinstance(delta, bool) or not isinstance(delta, int) or abs(delta) > 100000:
            raise ValueError("Invalid credit delta")
        with self._lock:
            record = self.contestants.get(contestant_id)
            if record is None:
                raise ValueError("Contestant not found")
            before = record["credits"]
            record["credits"] = max(0, record["credits"] + delta)
            record["lastDelta"] = record["credits"] - before
            record["lastResult"] = "manual"
            record["lastWager"] = 0
            record["resultRoundId"] = 0
            self.updated_at = time.time()
            snap = self._snapshot_locked()
            self._broadcast_locked(snap)
            return snap

    def reset_credits(self) -> dict:
        with self._lock:
            for record in self.contestants.values():
                record["credits"] = 10000
                record["correct"] = 0
                record["streak"] = 0
                record["bestStreak"] = 0
                record["lastDelta"] = 0
                record["lastResult"] = ""
                record["lastWager"] = 0
                record["resultRoundId"] = 0
            self.updated_at = time.time()
            snap = self._snapshot_locked()
            self._broadcast_locked(snap)
            return snap

    def clear_contestants(self) -> dict:
        with self._lock:
            self.contestants.clear()
            self.client_links.clear()
            self.responses.clear()
            self.response_times.clear()
            self.wagers.clear()
            self.wager_locked.clear()
            self.onboarding_complete = False
            self.avatar_events.clear()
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

    def auction_start(self, item_name: str = "Prize Auction", starting_bid: int = 1000, min_increment: int = 50) -> dict:
        with self._lock:
            self.mode = "auction"
            self.phase = "prompt"
            self.auction_active = True
            self.auction_item = (str(item_name or "").strip()[:48]) or "Prize Auction"
            self.auction_current_bid = max(1000, int(starting_bid))
            self.auction_min_increment = max(1, int(min_increment))
            self.auction_high_bidder_id = ""
            self.auction_high_bidder_name = ""
            self.auction_high_bidder_avatar = ""
            self.updated_at = time.time()
            snap = self._snapshot_locked()
            self._broadcast_locked(snap)
            return snap

    def effective_auction_increment(self) -> int:
        cur = self.auction_current_bid
        base = max(1, self.auction_min_increment)
        if cur >= 25000:
            return max(base, 2500)
        if cur >= 10000:
            return max(base, 1000)
        if cur >= 5000:
            return max(base, 500)
        if cur >= 2500:
            return max(base, 250)
        return base

    def auction_bid(self, client_id: str, amount: int) -> tuple[bool, dict, str]:
        with self._lock:
            cid = self.client_links.get(client_id)
            c = self.contestants.get(cid) if cid else None
            if not c:
                return False, self._snapshot_locked(client_id), "Join as a contestant first."
            if not self.auction_active:
                return False, self._snapshot_locked(client_id), "Auction is not active."
            if c["id"] == self.auction_high_bidder_id:
                return False, self._snapshot_locked(client_id), "You already hold the high bid."
            min_needed = (self.auction_current_bid + self.effective_auction_increment()) if self.auction_high_bidder_id else max(1, self.auction_current_bid)
            if amount < min_needed:
                return False, self._snapshot_locked(client_id), f"Bid must be at least {min_needed}."
            if int(c.get("credits", 0)) < amount:
                return False, self._snapshot_locked(client_id), "Insufficient credits for that bid."
            self.auction_current_bid = int(amount)
            self.auction_high_bidder_id = c["id"]
            self.auction_high_bidder_name = c["name"]
            self.auction_high_bidder_avatar = c.get("avatar", "")
            self.updated_at = time.time()
            snap = self._snapshot_locked(client_id)
            self._broadcast_locked(self._snapshot_locked())
            return True, snap, ""

    def auction_gavel(self) -> tuple[bool, dict]:
        with self._lock:
            if not self.auction_active:
                return False, self._snapshot_locked()
            self.auction_active = False
            if self.auction_high_bidder_id and self.auction_high_bidder_id in self.contestants and self.auction_current_bid > 0:
                c = self.contestants[self.auction_high_bidder_id]
                c["credits"] = max(0, int(c.get("credits", 0)) - self.auction_current_bid)
                self.auction_last_sold = {
                    "item": self.auction_item,
                    "winnerId": c["id"],
                    "winnerName": c["name"],
                    "winnerAvatar": c.get("avatar", ""),
                    "amount": self.auction_current_bid,
                }
                self.auction_sold_seq += 1
            self.updated_at = time.time()
            snap = self._snapshot_locked()
            self._broadcast_locked(snap)
            return True, snap

    def auction_reset(self) -> dict:
        with self._lock:
            self.auction_active = False
            self.auction_current_bid = 0
            self.auction_high_bidder_id = ""
            self.auction_high_bidder_name = ""
            self.auction_high_bidder_avatar = ""
            self.auction_last_sold = None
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
        cantina_config: dict | None = None,
        emotion_config: dict | None = None,
    ) -> dict:
        if phase not in ("idle", "intro", "wager", "prompt", "trial", "reveal"):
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
                self.emotion_choices.clear()
                self.emotion_forced_reveal_at = 0.0
                self.emotion_forced_actor_id = ""
                self.emotion_forced_target_name = ""
                if reset or mode_changed or not self.emotion_scores:
                    self.emotion_events.clear()
                    self.emotion_no_steal_streak = 0
                    self.emotion_scores = {
                        cid: {
                            "contestantId": cid,
                            "name": rec["name"],
                            "points": 0,
                            "earned": 0,
                            "strikesDealt": 0,
                            "hitsTaken": 0,
                            "nonStealRounds": 0,
                            "bonusPoints": 0,
                            "lastDelta": 0,
                            "lastAction": "",
                            "lastTargetName": "",
                            "lastHitBy": [],
                        }
                        for cid, rec in self.contestants.items()
                    }
            if new_round:
                if round_id is not None and round_id > self.round_id:
                    self.round_id = round_id
                else:
                    self.round_id += 1
                self.responses.clear()
                self.response_times.clear()
                self.wagers.clear()
                self.wager_locked.clear()
                self.serenity_results.clear()
                self.cantina_tapped.clear()
                self.cantina_hit_order.clear()
                self.cantina_hits.clear()
            elif entering_prompt_from_wager:
                # Preserve wagers placed in the wager phase while opening answers for this round.
                self.responses.clear()
                self.response_times.clear()
            if phase == "prompt" and (new_round or entering_prompt_from_wager):
                self.prompt_started_at = time.monotonic()

            if target_mode == "cantina" and isinstance(cantina_config, dict):
                self.cantina_config = dict(cantina_config)
            if target_mode == "serenity" and isinstance(serenity_config, dict):
                self.serenity_config = dict(serenity_config)
            if target_mode == "emotion" and isinstance(emotion_config, dict):
                self.emotion_config = dict(emotion_config)

            if phase == "reveal" and self.scored_round_id != self.round_id:
                if target_mode == "serenity":
                    self.scored_round_id = self.round_id
                    target_ms = float(self.serenity_config.get("targetMs", 10000) or 10000)
                    ranked = sorted(
                        self.serenity_results.items(),
                        key=lambda kv: (
                            abs(float(kv[1].get("elapsedMs", 0.0)) - target_ms),
                            -float(kv[1].get("totalScore", 0.0)),
                            str(kv[1].get("name", "")).lower(),
                        ),
                    )
                    prizes = (10000, 5000, 2000)
                    for idx, (responder_key, res) in enumerate(ranked):
                        award = prizes[idx] if idx < len(prizes) else 0
                        res["rank"] = idx + 1
                        res["awarded"] = award
                        if responder_key in self.contestants:
                            record = self.contestants[responder_key]
                            if award > 0:
                                record["credits"] += award
                                record["lastDelta"] = award
                                record["lastResult"] = "serenity"
                            else:
                                record["lastDelta"] = 0
                                record["lastResult"] = "miss"
                            record["lastWager"] = 0
                            record["resultRoundId"] = self.round_id
                    ranked_keys = {k for k, _ in ranked}
                    for cid, record in self.contestants.items():
                        if cid not in ranked_keys:
                            record["lastDelta"] = 0
                            record["lastResult"] = "miss"
                            record["lastWager"] = 0
                            record["resultRoundId"] = self.round_id
                elif target_mode == "cantina":
                    self.scored_round_id = self.round_id
                    self._resolve_cantina_round_locked()
                elif target_mode == "emotion":
                    self.scored_round_id = self.round_id
                    self._resolve_emotion_round_locked()
                else:
                    resolved_correct = (
                        correct_choice.strip()
                        if isinstance(correct_choice, str) and correct_choice.strip()
                        else choice_for_item_id(item_id)
                    )
                    if resolved_correct is not None:
                        self.scored_round_id = self.round_id
                        if target_mode == "trivia":
                            fastest_cid = None
                            fastest_time = float("inf")
                            for cid in self.contestants:
                                if self.responses.get(cid) == resolved_correct:
                                    t = self.response_times.get(cid, float("inf"))
                                    if t < fastest_time:
                                        fastest_time = t
                                        fastest_cid = cid
                            for cid, record in self.contestants.items():
                                bet = max(0, int(self.wagers.get(cid, 0)))
                                choice = self.responses.get(cid)
                                if choice == resolved_correct:
                                    base_award = TRIVIA_BASE_CREDITS + bet
                                    award = base_award + round(base_award * 0.25) if cid == fastest_cid else base_award
                                    record["credits"] += award
                                    record["correct"] += 1
                                    record["streak"] = int(record.get("streak", 0)) + 1
                                    record["bestStreak"] = max(int(record.get("bestStreak", 0)), record["streak"])
                                    record["lastDelta"] = award
                                    record["lastResult"] = "wager-win" if bet > 0 else "correct"
                                    record["lastWager"] = bet
                                    record["resultRoundId"] = self.round_id
                                elif bet > 0:
                                    before = record["credits"]
                                    record["credits"] = max(0, before - bet)
                                    record["streak"] = 0
                                    record["lastDelta"] = record["credits"] - before
                                    record["lastResult"] = "wager-loss"
                                    record["lastWager"] = bet
                                    record["resultRoundId"] = self.round_id
                                else:
                                    record["streak"] = 0
                                    record["lastDelta"] = 0
                                    record["lastResult"] = "miss"
                                    record["lastWager"] = 0
                                    record["resultRoundId"] = self.round_id
                        else:
                            fastest_cid = None
                            fastest_time = float("inf")
                            for cid in self.contestants:
                                if self.responses.get(cid) == resolved_correct:
                                    t = self.response_times.get(cid, float("inf"))
                                    if t < fastest_time:
                                        fastest_time = t
                                        fastest_cid = cid
                            for responder_key, choice in self.responses.items():
                                if choice == resolved_correct and responder_key in self.contestants:
                                    record = self.contestants[responder_key]
                                    award = HOLOTEST_CREDITS + round(HOLOTEST_CREDITS * 0.10) if responder_key == fastest_cid else HOLOTEST_CREDITS
                                    record["credits"] += award
                                    record["correct"] += 1
                                    record["streak"] = int(record.get("streak", 0)) + 1
                                    record["bestStreak"] = max(int(record.get("bestStreak", 0)), record["streak"])
                                    record["lastDelta"] = award
                                    record["lastResult"] = "correct"
                                    record["lastWager"] = 0
                                    record["resultRoundId"] = self.round_id
                            for cid, record in self.contestants.items():
                                if cid not in self.responses or self.responses.get(cid) != resolved_correct:
                                    record["streak"] = 0
                                    record["lastDelta"] = 0
                                    record["lastResult"] = "miss"
                                    record["lastWager"] = 0
                                    record["resultRoundId"] = self.round_id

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
        if isinstance(amount, bool) or not isinstance(amount, int) or amount < 0:
            raise ValueError("Wager amount must be a non-negative integer")
        with self._lock:
            if self.mode != "trivia" or self.phase != "wager" or round_id != self.round_id:
                return False, self._snapshot_locked(client_id)
            cid = self.client_links.get(client_id)
            responder_key = cid if cid and cid in self.contestants else client_id
            if responder_key in self.wager_locked:
                return False, self._snapshot_locked(client_id)
            available = self.contestants[cid]["credits"] if cid and cid in self.contestants else 0
            max_bet = max(0, int(available * 0.20))
            clamped = min(amount, max_bet)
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
                now = time.monotonic()
                self.responses[responder_key] = choice
                self.response_times[responder_key] = now
                if self.prompt_started_at is not None and responder_key in self.contestants:
                    self.contestants[responder_key]["lastReactionMs"] = max(0, round((now - self.prompt_started_at) * 1000))
                self.updated_at = time.time()
                self._broadcast_locked(self._snapshot_locked())
            return True, self._snapshot_locked(client_id)

    def _ensure_emotion_player_locked(self, cid: str) -> dict:
        if cid not in self.emotion_scores:
            self.emotion_scores[cid] = {
                "contestantId": cid,
                "name": self.contestants[cid]["name"],
                "points": 0,
                "earned": 0,
                "strikesDealt": 0,
                "hitsTaken": 0,
                "nonStealRounds": 0,
                "bonusPoints": 0,
                "lastDelta": 0,
                "lastAction": "",
                "lastTargetName": "",
                "lastHitBy": [],
            }
        return self.emotion_scores[cid]

    def _resolve_emotion_round_locked(self) -> None:
        import random
        now = time.time()
        for cid in self.contestants:
            self._ensure_emotion_player_locked(cid)

        effective: dict[str, dict] = {}
        for cid, rec in self.emotion_scores.items():
            rec["lastDelta"] = 0
            rec["lastHitBy"] = []
            ch = self.emotion_choices.get(cid)
            if ch:
                effective[cid] = dict(ch)
            else:
                effective[cid] = {"action": "protect", "targetId": None, "targetName": ""}

        stealers = [cid for cid, ch in effective.items() if ch["action"] == "steal" and ch.get("targetId")]
        self.emotion_forced_reveal_at = 0.0
        self.emotion_forced_actor_id = ""
        self.emotion_forced_target_name = ""

        if not stealers and self.emotion_no_steal_streak >= 2 and len(effective) >= 2:
            candidates = list(effective.keys())
            actor_id = random.choice(candidates)
            targets = [cid for cid in candidates if cid != actor_id and effective[cid]["action"] != "protect"]
            if not targets:
                targets = [cid for cid in candidates if cid != actor_id]
            target_id = random.choice(targets)
            target_name = self.contestants[target_id]["name"]
            effective[actor_id] = {
                "action": "steal",
                "targetId": target_id,
                "targetName": target_name,
                "forced": True,
            }
            self.emotion_forced_actor_id = actor_id
            self.emotion_forced_target_name = target_name
            self.emotion_forced_reveal_at = now + 5.0
            stealers = [actor_id]

        if stealers:
            self.emotion_no_steal_streak = 0
        else:
            self.emotion_no_steal_streak += 1

        steal_hits: dict[str, list[str]] = {}
        for actor_id in stealers:
            tid = effective[actor_id].get("targetId")
            if tid and tid in self.emotion_scores:
                steal_hits.setdefault(tid, []).append(self.emotion_scores[actor_id]["name"])

        for cid, rec in self.emotion_scores.items():
            ch = effective.get(cid, {"action": "protect"})
            act = ch["action"]
            rec["lastAction"] = act
            rec["lastTargetName"] = ch.get("targetName", "")
            delta = 0

            if act == "earn":
                delta += 1000
                rec["earned"] += 1000
                rec["nonStealRounds"] += 1
            elif act == "protect":
                rec["nonStealRounds"] += 1
            elif act == "steal":
                tid = ch.get("targetId")
                target_protected = bool(tid and effective.get(tid, {}).get("action") == "protect")
                if not target_protected:
                    delta += 2500
                    rec["earned"] += 1000
                rec["strikesDealt"] += 1
                self.emotion_events.append({
                    "type": "subtract",
                    "actorId": cid,
                    "actorName": rec["name"],
                    "targetId": tid,
                    "targetName": ch.get("targetName", ""),
                    "amount": 0 if target_protected else 1000,
                    "blocked": target_protected,
                    "ts": now,
                })

            if act != "protect" and cid in steal_hits:
                attackers = steal_hits[cid]
                loss = 1000 * len(attackers)
                delta -= loss
                rec["hitsTaken"] += len(attackers)
                rec["lastHitBy"] = list(attackers)

            rec["points"] += delta
            rec["lastDelta"] = delta

        is_final = bool(self.emotion_config.get("isFinal"))
        if is_final:
            for cid, rec in self.emotion_scores.items():
                bonus = int(rec.get("nonStealRounds", 0)) * 1000
                rec["bonusPoints"] = bonus
                rec["points"] += bonus
                if cid in self.contestants:
                    record = self.contestants[cid]
                    before = record["credits"]
                    record["credits"] = max(0, before + int(rec["points"]))
                    record["lastDelta"] = record["credits"] - before
                    record["lastResult"] = "emotion"
                    record["lastWager"] = 0
                    record["resultRoundId"] = self.round_id

        if len(self.emotion_events) > 20:
            self.emotion_events = self.emotion_events[-20:]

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
        if action not in ("earn", "protect", "steal"):
            raise ValueError("Invalid emotion action")
        with self._lock:
            if self.mode != "emotion" or self.phase != "prompt" or round_id != self.round_id:
                return False, self._snapshot_locked(cid_clean)
            actor_id = self.client_links.get(cid_clean)
            if not actor_id or actor_id not in self.contestants:
                return False, self._snapshot_locked(cid_clean)
            self._ensure_emotion_player_locked(actor_id)
            target_name = ""
            if action == "steal":
                if not target_id or target_id == actor_id or target_id not in self.contestants:
                    return False, self._snapshot_locked(cid_clean)
                target_name = self.contestants[target_id]["name"]
            self.emotion_choices[actor_id] = {
                "action": action,
                "targetId": target_id if action == "steal" else None,
                "targetName": target_name,
            }
            self.updated_at = time.time()
            self._broadcast_locked(self._snapshot_locked())
            return True, self._snapshot_locked(cid_clean)

    def _resolve_cantina_round_locked(self) -> None:
        prizes = (10000, 5000, 2000)
        hits = [h for h in self.cantina_hits if h.get("hit")]
        hits.sort(
            key=lambda h: (
                h.get("latencyMs") is None,
                h.get("latencyMs") if h.get("latencyMs") is not None else 10**9,
                h.get("_seq", 0),
            )
        )
        self.cantina_hit_order = [h["id"] for h in hits]
        hit_ids = set()
        for idx, h in enumerate(hits):
            award = prizes[idx] if idx < len(prizes) else 0
            h["place"] = idx + 1
            h["award"] = award
            hit_ids.add(h["id"])
            record = self.contestants.get(h["id"])
            if record is None:
                continue
            record["credits"] += award
            record["correct"] += 1
            record["streak"] = int(record.get("streak", 0)) + 1
            record["bestStreak"] = max(int(record.get("bestStreak", 0)), record["streak"])
            record["lastDelta"] = award
            record["lastResult"] = "correct" if award > 0 else "miss"
            record["lastWager"] = 0
            record["lastLatencyMs"] = h.get("latencyMs")
            record["resultRoundId"] = self.round_id
        for cid, record in self.contestants.items():
            if cid in hit_ids:
                continue
            record["streak"] = 0
            record["lastDelta"] = 0
            record["lastResult"] = "miss"
            record["lastWager"] = 0
            record["resultRoundId"] = self.round_id

    def submit_cantina_tap(
        self, client_id: str, round_id: int, x: float, y: float, latency_ms: int | None = None
    ) -> tuple[bool, dict]:
        if not client_id or len(client_id) > 128:
            raise ValueError("Invalid clientId")
        with self._lock:
            if self.mode != "cantina" or self.phase != "prompt" or round_id != self.round_id:
                return False, self._snapshot_locked(client_id)
            cid = self.client_links.get(client_id)
            responder_key = cid if cid and cid in self.contestants else client_id
            if responder_key in self.cantina_tapped:
                return False, self._snapshot_locked(client_id)
            self.cantina_tapped.add(responder_key)
            target = (self.cantina_config or {}).get("target") or {}
            tx = float(target.get("x", 61))
            ty = float(target.get("y", 43))
            tr = max(1.0, float(target.get("r", 8)))
            hit = (((x - tx) / tr) ** 2 + ((y - ty) / (tr * 1.4)) ** 2) <= 1.0
            # Record only; credits are awarded once at reveal, ranked by on-device latency.
            self.cantina_hits.append({
                "id": responder_key,
                "hit": bool(hit),
                "latencyMs": latency_ms,
                "x": round(float(x), 2),
                "y": round(float(y), 2),
                "award": 0,
                "place": 0,
                "_seq": len(self.cantina_hits),
            })
            self.updated_at = time.time()
            self._broadcast_locked(self._snapshot_locked())
            return True, self._snapshot_locked(client_id)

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

    def _ensure_emotion_player_locked(self, cid: str) -> dict:
        if cid not in self.emotion_scores:
            self.emotion_scores[cid] = {
                "contestantId": cid,
                "name": self.contestants[cid]["name"],
                "points": 0,
                "earned": 0,
                "strikesDealt": 0,
                "hitsTaken": 0,
                "nonStealRounds": 0,
                "bonusPoints": 0,
                "lastDelta": 0,
                "lastAction": "",
                "lastTargetName": "",
                "lastHitBy": [],
            }
        return self.emotion_scores[cid]

    def _resolve_emotion_round_locked(self) -> None:
        import random
        now = time.time()
        for cid in self.contestants:
            self._ensure_emotion_player_locked(cid)

        effective: dict[str, dict] = {}
        for cid, rec in self.emotion_scores.items():
            rec["lastDelta"] = 0
            rec["lastHitBy"] = []
            ch = self.emotion_choices.get(cid)
            if ch:
                effective[cid] = dict(ch)
            else:
                effective[cid] = {"action": "protect", "targetId": None, "targetName": ""}

        stealers = [cid for cid, ch in effective.items() if ch["action"] == "steal" and ch.get("targetId")]
        self.emotion_forced_reveal_at = 0.0
        self.emotion_forced_actor_id = ""
        self.emotion_forced_target_name = ""

        if not stealers and self.emotion_no_steal_streak >= 2 and len(effective) >= 2:
            candidates = list(effective.keys())
            actor_id = random.choice(candidates)
            targets = [cid for cid in candidates if cid != actor_id and effective[cid]["action"] != "protect"]
            if not targets:
                targets = [cid for cid in candidates if cid != actor_id]
            target_id = random.choice(targets)
            target_name = self.contestants[target_id]["name"]
            effective[actor_id] = {
                "action": "steal",
                "targetId": target_id,
                "targetName": target_name,
                "forced": True,
            }
            self.emotion_forced_actor_id = actor_id
            self.emotion_forced_target_name = target_name
            self.emotion_forced_reveal_at = now + 5.0
            stealers = [actor_id]

        if stealers:
            self.emotion_no_steal_streak = 0
        else:
            self.emotion_no_steal_streak += 1

        steal_hits: dict[str, list[str]] = {}
        for actor_id in stealers:
            tid = effective[actor_id].get("targetId")
            if tid and tid in self.emotion_scores:
                steal_hits.setdefault(tid, []).append(self.emotion_scores[actor_id]["name"])

        for cid, rec in self.emotion_scores.items():
            ch = effective.get(cid, {"action": "protect"})
            act = ch["action"]
            rec["lastAction"] = act
            rec["lastTargetName"] = ch.get("targetName", "")
            delta = 0

            if act == "earn":
                delta += 1000
                rec["earned"] += 1000
                rec["nonStealRounds"] += 1
            elif act == "protect":
                rec["nonStealRounds"] += 1
            elif act == "steal":
                tid = ch.get("targetId")
                target_protected = bool(tid and effective.get(tid, {}).get("action") == "protect")
                if not target_protected:
                    delta += 2500
                    rec["earned"] += 1000
                rec["strikesDealt"] += 1
                self.emotion_events.append({
                    "type": "subtract",
                    "actorId": cid,
                    "actorName": rec["name"],
                    "targetId": tid,
                    "targetName": ch.get("targetName", ""),
                    "amount": 0 if target_protected else 1000,
                    "blocked": target_protected,
                    "ts": now,
                })

            if act != "protect" and cid in steal_hits:
                attackers = steal_hits[cid]
                loss = 1000 * len(attackers)
                delta -= loss
                rec["hitsTaken"] += len(attackers)
                rec["lastHitBy"] = list(attackers)

            rec["points"] += delta
            rec["lastDelta"] = delta

        is_final = bool(self.emotion_config.get("isFinal"))
        if is_final:
            for cid, rec in self.emotion_scores.items():
                bonus = int(rec.get("nonStealRounds", 0)) * 1000
                rec["bonusPoints"] = bonus
                rec["points"] += bonus
                if cid in self.contestants:
                    record = self.contestants[cid]
                    before = record["credits"]
                    record["credits"] = max(0, before + int(rec["points"]))
                    record["lastDelta"] = record["credits"] - before
                    record["lastResult"] = "emotion"
                    record["lastWager"] = 0
                    record["resultRoundId"] = self.round_id

        if len(self.emotion_events) > 20:
            self.emotion_events = self.emotion_events[-20:]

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
        if action not in ("earn", "protect", "steal"):
            raise ValueError("Invalid emotion action")
        with self._lock:
            if self.mode != "emotion" or self.phase != "prompt" or round_id != self.round_id:
                return False, self._snapshot_locked(cid_clean)
            actor_id = self.client_links.get(cid_clean)
            if not actor_id or actor_id not in self.contestants:
                return False, self._snapshot_locked(cid_clean)
            self._ensure_emotion_player_locked(actor_id)
            target_name = ""
            if action == "steal":
                if not target_id or target_id == actor_id or target_id not in self.contestants:
                    return False, self._snapshot_locked(cid_clean)
                target_name = self.contestants[target_id]["name"]
            self.emotion_choices[actor_id] = {
                "action": action,
                "targetId": target_id if action == "steal" else None,
                "targetName": target_name,
            }
            self.updated_at = time.time()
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
SANDBOX_HUB = SessionHub()


def avatar_video_jobs_snapshot() -> dict:
    """Build the durable avatar-video queue from source assets and imported outputs."""
    choices = json.loads(AVATAR_CHOICES_PATH.read_text(encoding="utf-8"))
    try:
        manifest = json.loads(AVATAR_VIDEO_MANIFEST.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError):
        manifest = {"videos": {}}
    records = manifest.get("videos", {}) if isinstance(manifest.get("videos"), dict) else {}
    fallbacks = manifest.get("fallbacks", {}) if isinstance(manifest.get("fallbacks"), dict) else {}

    jobs: list[dict] = []
    for player, config in choices.get("players", {}).items():
        for choice in config.get("choices", []):
            image_name = str(choice.get("file", ""))
            name = Path(image_name).stem
            if not re.fullmatch(r"[a-z]+\d{2}", name):
                continue
            prompt_path = AVATAR_PROMPTS_DIR / f"{name}.txt"
            action_prompt_path = AVATAR_ACTION_PROMPTS_DIR / f"{name}.txt"
            video_path = AVATAR_VIDEOS_DIR / f"{name}.mp4"
            record = records.get(name, {}) if isinstance(records.get(name), dict) else {}
            verified = bool(video_path.is_file() and record.get("verified") is True)
            fallback = fallbacks.get(name, {}) if isinstance(fallbacks.get(name), dict) else {}
            fallback_ready = bool(
                not video_path.is_file()
                and fallback.get("verified") is True
                and fallback.get("effect") == "leader-promotion"
                and (APP_DIR / str(fallback.get("file", ""))).is_file()
            )
            fullbody_path = APP_DIR / "media" / "avatar-fullbody" / f"{name}.png"
            reference_url = (
                f"./media/avatar-fullbody/{name}.png"
                if fullbody_path.is_file()
                else f"./media/avatars/{image_name}"
            )
            jobs.append({
                "name": name,
                "player": player.title(),
                "label": str(choice.get("label", name)),
                "imageUrl": reference_url,
                "referenceKind": "full-body" if fullbody_path.is_file() else "portrait",
                "prompt": prompt_path.read_text(encoding="utf-8") if prompt_path.is_file() else "",
                "actionPrompt": action_prompt_path.read_text(encoding="utf-8") if action_prompt_path.is_file() else "",
                "status": "imported" if verified else ("unverified" if video_path.is_file() else ("fallback" if fallback_ready else "pending")),
                "videoUrl": f"./media/avatar-videos/{name}.mp4" if video_path.is_file() else None,
                "details": record if verified else None,
                "fallback": fallback if fallback_ready else None,
            })
    return {"schemaVersion": 1, "jobs": jobs, "updatedAt": time.time()}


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

    def _api_context(self, parsed) -> tuple[SessionHub, str]:
        prefix = "/sandbox-api/"
        if parsed.path.startswith(prefix):
            return SANDBOX_HUB, "/api/" + parsed.path[len(prefix):]
        return HUB, parsed.path

    def do_GET(self) -> None:
        parsed = urlparse(self.path)
        hub, api_path = self._api_context(parsed)
        if api_path == "/api/avatar-video-jobs":
            try:
                self._send_json(avatar_video_jobs_snapshot())
            except (OSError, json.JSONDecodeError) as exc:
                self._send_json({"error": f"Avatar queue unavailable: {exc}"}, status=500)
            return

        if api_path == "/api/cantina-scenes":
            if CANTINA_SCENES_PATH.is_file():
                try:
                    data = json.loads(CANTINA_SCENES_PATH.read_text(encoding="utf-8"))
                    scenes = data if isinstance(data, list) else data.get("scenes", [])
                    self._send_json({"scenes": scenes})
                except (OSError, json.JSONDecodeError) as exc:
                    self._send_json({"error": f"Failed to read cantina scenes: {exc}"}, status=500)
            else:
                self._send_json({"scenes": []})
            return

        if api_path == "/api/cantina-scenes":
            scenes = body if isinstance(body, list) else body.get("scenes")
            if not isinstance(scenes, list):
                self._send_json({"error": "scenes must be a list"}, status=400)
                return
            try:
                CANTINA_SCENES_PATH.parent.mkdir(parents=True, exist_ok=True)
                tmp_path = CANTINA_SCENES_PATH.with_suffix(".json.tmp")
                tmp_path.write_text(json.dumps(scenes, indent=2) + "\n", encoding="utf-8")
                tmp_path.replace(CANTINA_SCENES_PATH)
                self._send_json({"ok": True, "count": len(scenes)})
            except OSError as exc:
                self._send_json({"error": f"Failed to save cantina scenes: {exc}"}, status=500)
            return

        if api_path == "/api/state":
            qs = parse_qs(parsed.query)
            client_id = qs.get("clientId", [None])[0]
            self._send_json(hub.snapshot(client_id))
            return

        if api_path == "/api/events":
            self._handle_sse(hub)
            return

        self._serve_static_with_range()

    def do_POST(self) -> None:
        parsed = urlparse(self.path)
        hub, api_path = self._api_context(parsed)
        try:
            body = self._read_json()
        except Exception:
            self._send_json({"error": "Invalid JSON"}, status=400)
            return

        if api_path == "/api/cantina-scenes":
            scenes = body if isinstance(body, list) else body.get("scenes")
            if not isinstance(scenes, list):
                self._send_json({"error": "scenes must be a list"}, status=400)
                return
            try:
                CANTINA_SCENES_PATH.parent.mkdir(parents=True, exist_ok=True)
                tmp_path = CANTINA_SCENES_PATH.with_suffix(".json.tmp")
                tmp_path.write_text(json.dumps(scenes, indent=2) + "\n", encoding="utf-8")
                tmp_path.replace(CANTINA_SCENES_PATH)
                self._send_json({"ok": True, "count": len(scenes)})
            except OSError as exc:
                self._send_json({"error": f"Failed to save cantina scenes: {exc}"}, status=500)
            return

        if api_path == "/api/state":
            phase = body.get("phase", "idle")
            mode = body.get("mode")
            choices = body.get("choices")
            round_id = body.get("roundId")
            reset = bool(body.get("reset", False))
            item_id = body.get("itemId")
            correct_choice = body.get("correctChoice")
            serenity_config = body.get("serenityConfig")
            cantina_config = body.get("cantinaConfig")
            emotion_config = body.get("emotionConfig")
            try:
                snap = hub.update_from_main(
                    phase=phase,
                    mode=mode,
                    choices=choices,
                    round_id=round_id,
                    reset=reset,
                    item_id=item_id,
                    correct_choice=correct_choice,
                    serenity_config=serenity_config,
                    cantina_config=cantina_config,
                    emotion_config=emotion_config,
                )
            except ValueError as exc:
                self._send_json({"error": str(exc)}, status=400)
                return
            self._send_json(snap)
            return

        if api_path == "/api/cantina/tap":
            client_id = str(body.get("clientId", "")).strip()
            try:
                round_id = int(body.get("roundId", -1))
                x = float(body.get("x", -1))
                y = float(body.get("y", -1))
                raw_latency = body.get("latencyMs")
                latency_ms = max(0, int(raw_latency)) if raw_latency is not None else None
                accepted, snap = hub.submit_cantina_tap(client_id, round_id, x, y, latency_ms=latency_ms)
            except (TypeError, ValueError) as exc:
                self._send_json({"error": str(exc)}, status=400)
                return
            self._send_json({"accepted": accepted, **snap}, status=200)
            return

        if api_path == "/api/wager":
            client_id = str(body.get("clientId", "")).strip()
            try:
                round_id = int(body.get("roundId", -1))
                amount = int(body.get("amount", 0))
                accepted, snap = hub.submit_wager(client_id, round_id, amount)
            except (TypeError, ValueError) as exc:
                self._send_json({"error": str(exc)}, status=400)
                return
            self._send_json({"accepted": accepted, **snap}, status=200)
            return

        if api_path == "/api/respond":
            client_id = str(body.get("clientId", "")).strip()
            choice = str(body.get("choice", "")).strip()
            try:
                round_id = int(body.get("roundId", -1))
                accepted, snap = hub.submit_response(client_id, round_id, choice)
            except (TypeError, ValueError) as exc:
                self._send_json({"error": str(exc)}, status=400)
                return
            self._send_json({"accepted": accepted, **snap}, status=200)
            return

        if api_path == "/api/serenity":
            client_id = str(body.get("clientId", "")).strip()
            try:
                round_id = int(body.get("roundId", -1))
                elapsed_ms = float(body.get("elapsedMs", 0))
                steadiness = float(body.get("steadiness", 0))
                accepted, snap = hub.submit_serenity(client_id, round_id, elapsed_ms, steadiness)
            except (TypeError, ValueError) as exc:
                self._send_json({"error": str(exc)}, status=400)
                return
            self._send_json({"accepted": accepted, **snap}, status=200)
            return

        if api_path == "/api/emotion":
            client_id = str(body.get("clientId", "")).strip()
            action = str(body.get("action", "")).strip()
            target_id = body.get("targetId")
            try:
                round_id = int(body.get("roundId", -1))
                accepted, snap = hub.submit_emotion_action(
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

        if api_path == "/api/contestants/join":
            client_id = str(body.get("clientId", "")).strip()
            name = str(body.get("name", ""))
            avatar = body.get("avatar")
            try:
                contestant, snap = hub.join_contestant(client_id, name, avatar)
            except ValueError as exc:
                self._send_json({"error": str(exc)}, status=400)
                return
            self._send_json({"contestant": contestant, **snap}, status=200)
            return

        if api_path == "/api/avatar/selected":
            client_id = str(body.get("clientId", "")).strip()
            try:
                snap = hub.announce_avatar(client_id)
            except ValueError as exc:
                self._send_json({"error": str(exc)}, status=400)
                return
            self._send_json(snap, status=200)
            return

        if api_path == "/api/contestants":
            name = str(body.get("name", ""))
            avatar = body.get("avatar")
            try:
                contestant, snap = hub.add_contestant(name, avatar)
            except ValueError as exc:
                self._send_json({"error": str(exc)}, status=400)
                return
            self._send_json({"contestant": contestant, **snap}, status=200)
            return

        if api_path == "/api/contestants/remove":
            contestant_id = str(body.get("id", "")).strip()
            snap = hub.remove_contestant(contestant_id)
            self._send_json(snap, status=200)
            return

        if api_path == "/api/contestants/adjust":
            contestant_id = str(body.get("id", "")).strip()
            try:
                delta = int(body.get("delta", 0))
                snap = hub.adjust_credits(contestant_id, delta)
            except (TypeError, ValueError) as exc:
                self._send_json({"error": str(exc)}, status=400)
                return
            self._send_json(snap, status=200)
            return

        if api_path == "/api/contestants/reset-credits":
            snap = hub.reset_credits()
            self._send_json(snap, status=200)
            return

        if api_path == "/api/contestants/clear":
            snap = hub.clear_contestants()
            self._send_json(snap, status=200)
            return

        if api_path == "/api/onboarding":
            complete = bool(body.get("complete", True))
            snap = hub.set_onboarding_complete(complete)
            self._send_json(snap, status=200)
            return

        if api_path == "/api/auction/start":
            snap = hub.auction_start(
                item_name=str(body.get("item", "Prize Auction")),
                starting_bid=int(body.get("startingBid", 0)),
                min_increment=int(body.get("minIncrement", 100)),
            )
            self._send_json(snap, status=200)
            return

        if api_path == "/api/auction/bid":
            client_id = str(body.get("clientId") or "").strip()[:64]
            try:
                amount = int(body.get("amount", 0))
            except (TypeError, ValueError):
                self._send_json({"error": "Invalid bid amount"}, status=400)
                return
            ok, snap, err = hub.auction_bid(client_id, amount)
            if not ok:
                snap["error"] = err
                self._send_json(snap, status=400)
                return
            self._send_json(snap, status=200)
            return

        if api_path == "/api/auction/gavel":
            ok, snap = hub.auction_gavel()
            self._send_json(snap, status=200 if ok else 400)
            return

        if api_path == "/api/auction/reset":
            snap = hub.auction_reset()
            self._send_json(snap, status=200)
            return

        self._send_json({"error": "Not found"}, status=404)

    def _handle_sse(self, hub: SessionHub) -> None:
        self.send_response(200)
        self.send_header("Content-Type", "text/event-stream; charset=utf-8")
        self.send_header("Cache-Control", "no-cache, no-store")
        self.send_header("Connection", "keep-alive")
        self.send_header("X-Accel-Buffering", "no")
        self.end_headers()

        q = hub.subscribe()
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
            hub.unsubscribe(q)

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
        if path.endswith((".html", ".js", ".css", ".json", ".webmanifest")):
            # App code must never be served stale from the browser's HTTP cache.
            self.send_header("Cache-Control", "no-store")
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


def _print_terminal_qr(url: str) -> None:
    """Print a scannable QR code in the terminal if qrcode or qrencode is available."""
    try:
        import qrcode  # type: ignore

        qr = qrcode.QRCode(border=1)
        qr.add_data(url)
        qr.make(fit=True)
        qr.print_ascii(invert=True)
        return
    except Exception:
        pass
    import shutil
    import subprocess

    qrencode = shutil.which("qrencode")
    if qrencode:
        try:
            subprocess.run([qrencode, "-t", "ANSIUTF8", url], check=False)
        except OSError:
            pass


def main() -> int:
    mimetypes.add_type("application/manifest+json", ".webmanifest")
    parser = argparse.ArgumentParser(description="Run the local Wi-Fi Holotest server for Main + Contestant iPads.")
    parser.add_argument("--host", default="0.0.0.0", help="Bind address (default: 0.0.0.0)")
    parser.add_argument("--port", type=int, default=8000, help="Port to listen on (default: 8000)")
    args = parser.parse_args()

    lan_ip = detect_lan_ip()
    mdns_host = socket.gethostname().split(".")[0]
    main_url = f"http://{lan_ip}:{args.port}/"
    server = ThreadingHTTPServer((args.host, args.port), HolotestHandler)
    print("Holotest local Wi-Fi server running:")
    print(f"  Main iPad:       {main_url}")
    print(f"  mDNS (.local):   http://{mdns_host}.local:{args.port}/")
    print(f"  Test of Knowledge: http://{lan_ip}:{args.port}/#/trivia")
    print(f"  Scoreboard:      http://{lan_ip}:{args.port}/#/scoreboard")
    print(f"  Contestant iPad: http://{lan_ip}:{args.port}/#/contestant")
    print(f"  Local preview:   http://localhost:{args.port}/")
    _print_terminal_qr(main_url)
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
