"""Room registry for THE EXPERIMENT.

Each room owns a completely separate SQLite database and simulation engine, so
experiments can run in parallel without sharing contestants, votes or history.
The registry itself is a small JSON file next to the databases.

An experiment never starts on its own. A room is created in the lobby and only
becomes live when its host explicitly starts it. The official room follows the
same rule: it is listed on the landing page as NOT STARTED until the host opens
it with the server's host code.
"""
from __future__ import annotations

import json
import os
import re
import secrets
import threading
import time
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

from .engine import Engine

ROOM_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"
HOST_CODE_RE = re.compile(r"^[A-Z]{4}$")
TOKEN_TTL = 7 * 24 * 60 * 60
MAX_ROOMS = 40


def utcnow() -> str:
    return datetime.now(timezone.utc).isoformat(timespec="seconds")


def clean_name(value: Any) -> str:
    name = " ".join(str(value or "").split())
    name = "".join(ch for ch in name if ch.isprintable())
    return name[:36]


class RoomManager:
    def __init__(self, data_dir: Path, official_host_code: str, official_code: str = "MAIN"):
        self.data_dir = data_dir
        self.rooms_dir = data_dir / "rooms"
        self.registry_path = data_dir / "rooms.json"
        self.official_code = (official_code or "MAIN").strip().upper()[:4] or "MAIN"
        self.official_host_code = (official_host_code or "STAR").strip().upper()
        self.lock = threading.RLock()
        self.tokens: dict[str, dict[str, Any]] = {}
        self.engines: dict[str, Engine] = {}
        self.data_dir.mkdir(parents=True, exist_ok=True)
        self.rooms_dir.mkdir(parents=True, exist_ok=True)
        self.rooms: dict[str, dict[str, Any]] = self._load()
        self._ensure_official()
        self._resume_live()

    # ------------------------------------------------------------------
    # Registry persistence
    # ------------------------------------------------------------------
    def _load(self) -> dict[str, dict[str, Any]]:
        try:
            raw = json.loads(self.registry_path.read_text(encoding="utf-8"))
        except (OSError, ValueError):
            return {}
        rooms = raw.get("rooms") if isinstance(raw, dict) else None
        if not isinstance(rooms, dict):
            return {}
        cleaned: dict[str, dict[str, Any]] = {}
        for code, room in rooms.items():
            if not isinstance(room, dict):
                continue
            code = str(code).upper()[:4]
            if not code:
                continue
            room["code"] = code
            room.setdefault("name", f"ROOM {code}")
            room.setdefault("kind", "custom")
            room.setdefault("host_code", "")
            room.setdefault("status", "lobby")
            room.setdefault("created_at", utcnow())
            room.setdefault("started_at", None)
            room.setdefault("ended_at", None)
            room.setdefault("db", f"rooms/{code.lower()}.db")
            cleaned[code] = room
        return cleaned

    def _save(self) -> None:
        payload = {"official": self.official_code, "rooms": self.rooms}
        temp = self.registry_path.with_suffix(".json.tmp")
        temp.write_text(json.dumps(payload, indent=2, ensure_ascii=False), encoding="utf-8")
        os.replace(temp, self.registry_path)

    def _ensure_official(self) -> None:
        with self.lock:
            room = self.rooms.get(self.official_code)
            if room is None:
                self.rooms[self.official_code] = {
                    "code": self.official_code,
                    "name": "THE OFFICIAL EXPERIMENT",
                    "kind": "official",
                    "host_code": self.official_host_code,
                    "status": "lobby",
                    "created_at": utcnow(),
                    "started_at": None,
                    "ended_at": None,
                    "db": f"rooms/{self.official_code.lower()}.db",
                }
            else:
                room["kind"] = "official"
                room["host_code"] = self.official_host_code
                room["db"] = room.get("db") or f"rooms/{self.official_code.lower()}.db"
            self._save()

    def _resume_live(self) -> None:
        """Bring live rooms back after a server restart, without starting new ones."""
        for code, room in list(self.rooms.items()):
            if room.get("status") != "live":
                continue
            try:
                self._engine_for(room)
            except Exception as error:  # noqa: BLE001
                print(f"[rooms] could not resume {code}: {error}")
                room["status"] = "lobby"
                room["started_at"] = None
                self._save()

    def _engine_for(self, room: dict[str, Any]) -> Engine:
        code = room["code"]
        engine = self.engines.get(code)
        if engine is not None:
            return engine
        db_path = self.data_dir / room["db"]
        engine = Engine(db_path, room["host_code"] or self.official_host_code)
        self.engines[code] = engine
        return engine

    # ------------------------------------------------------------------
    # Queries
    # ------------------------------------------------------------------
    def get(self, code: str | None) -> dict[str, Any] | None:
        if not code:
            return None
        with self.lock:
            return self.rooms.get(str(code).strip().upper())

    def get_or_official(self, code: str | None) -> dict[str, Any] | None:
        return self.get(code or self.official_code)

    def engine(self, code: str | None) -> Engine | None:
        room = self.get(code)
        if not room or room.get("status") != "live":
            return None
        return self.engines.get(room["code"])

    def summary(self, room: dict[str, Any]) -> dict[str, Any]:
        engine = self.engines.get(room["code"]) if room.get("status") == "live" else None
        stats = engine.summary() if engine else None
        return {
            "code": room["code"],
            "name": room["name"],
            "kind": room.get("kind", "custom"),
            "status": room.get("status", "lobby"),
            "created_at": room.get("created_at"),
            "started_at": room.get("started_at"),
            "stats": stats,
        }

    def public_room(self, room: dict[str, Any], host: bool = False) -> dict[str, Any]:
        data = self.summary(room)
        if host:
            data["host_code"] = room.get("host_code", "")
        return data

    def list_public(self) -> list[dict[str, Any]]:
        with self.lock:
            rooms = [self.public_room(room) for room in self.rooms.values()]
        order = {"official": 0, "live": 0, "lobby": 1, "ended": 2}
        rooms.sort(key=lambda r: (order.get(r["kind"], 0), order.get(r["status"], 2), r["code"]))
        official = next((r for r in rooms if r["kind"] == "official"), None)
        others = [r for r in rooms if r["kind"] != "official"]
        return ([official] if official else []) + others

    def mode(self) -> str:
        for engine in self.engines.values():
            return engine.ai.mode
        return "SIMULATION"

    # ------------------------------------------------------------------
    # Tokens
    # ------------------------------------------------------------------
    def _prune(self) -> None:
        now = time.time()
        for token, item in list(self.tokens.items()):
            if item["expires"] <= now:
                self.tokens.pop(token, None)

    def issue(self, code: str) -> str:
        token = secrets.token_urlsafe(32)
        with self.lock:
            self._prune()
            self.tokens[token] = {"room": code, "expires": time.time() + TOKEN_TTL}
        return token

    def verify(self, token: str | None, code: str | None) -> bool:
        if not token or not code:
            return False
        with self.lock:
            self._prune()
            item = self.tokens.get(token)
            return bool(item and item["room"] == str(code).upper())

    def logout(self, token: str | None) -> None:
        if not token:
            return
        with self.lock:
            self.tokens.pop(token, None)

    def login(self, code: str, room_code: str | None) -> dict[str, Any]:
        room = self.get_or_official(room_code)
        if room is None:
            return {"ok": False, "error": "That room does not exist."}
        supplied = str(code or "").strip().upper()
        if not supplied or supplied != str(room.get("host_code", "")).upper():
            return {"ok": False, "error": "Host code rejected."}
        token = self.issue(room["code"])
        return {"ok": True, "token": token, "room": self.public_room(room, host=True)}

    # ------------------------------------------------------------------
    # Room lifecycle
    # ------------------------------------------------------------------
    def _new_code(self) -> str:
        for _ in range(200):
            code = "".join(secrets.choice(ROOM_ALPHABET) for _ in range(4))
            if code not in self.rooms and code != self.official_code:
                return code
        raise RuntimeError("Could not allocate a room code.")

    def create(self, name: Any, host_code: Any) -> dict[str, Any]:
        if len(self.rooms) >= MAX_ROOMS:
            return {"ok": False, "error": "The server is hosting too many rooms. Try again later."}
        room_name = clean_name(name) or "A PRIVATE EXPERIMENT"
        supplied = str(host_code or "").strip().upper()
        if supplied:
            if not HOST_CODE_RE.fullmatch(supplied):
                return {"ok": False, "error": "Host code must be exactly four letters."}
            host = supplied
        else:
            host = "".join(secrets.choice("ABCDEFGHJKLMNPQRSTUVWXYZ") for _ in range(4))
        with self.lock:
            code = self._new_code()
            room = {
                "code": code,
                "name": room_name.upper(),
                "kind": "custom",
                "host_code": host,
                "status": "lobby",
                "created_at": utcnow(),
                "started_at": None,
                "ended_at": None,
                "db": f"rooms/{code.lower()}.db",
            }
            self.rooms[code] = room
            self._save()
            token = self.issue(code)
        return {
            "ok": True,
            "token": token,
            "host_code": host,
            "room": self.public_room(room, host=True),
        }

    def start(self, code: str) -> dict[str, Any]:
        room = self.get(code)
        if room is None:
            return {"ok": False, "error": "That room does not exist."}
        with self.lock:
            if room.get("status") == "live":
                return {"ok": True, "room": self.public_room(room, host=True)}
            if room.get("status") == "ended":
                return {"ok": False, "error": "This room has ended."}
            room["status"] = "live"
            room["started_at"] = utcnow()
            try:
                self._engine_for(room)
            except Exception as error:  # noqa: BLE001
                room["status"] = "lobby"
                room["started_at"] = None
                self._save()
                return {"ok": False, "error": f"The room could not start: {error}"}
            self._save()
        return {"ok": True, "room": self.public_room(room, host=True)}

    def reset_room(self, code: str) -> dict[str, Any]:
        """Reset a live room's experiment without ending the room itself."""
        room = self.get(code)
        if room is None:
            return {"ok": False, "error": "That room does not exist."}
        engine = self.engines.get(room["code"])
        if engine is None:
            return {"ok": False, "error": "This room has not started."}
        engine.reset_experiment(announce=True)
        return {"ok": True}

    def stop(self) -> None:
        for engine in self.engines.values():
            engine.running = False
