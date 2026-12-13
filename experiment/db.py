"""SQLite storage for THE EXPERIMENT.

A single process owns the database. Reads and writes are serialized with a lock
so the simulation thread, SSE stream and request threads cannot interleave a
write transaction.
"""
from __future__ import annotations

import json
import sqlite3
import threading
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Iterable


def utcnow() -> str:
    return datetime.now(timezone.utc).isoformat(timespec="seconds")


SCHEMA = """
CREATE TABLE IF NOT EXISTS meta (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS experiment (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    number INTEGER NOT NULL DEFAULT 1,
    format TEXT NOT NULL DEFAULT 'STARFALLEN',
    status TEXT NOT NULL DEFAULT 'active',
    phase TEXT NOT NULL DEFAULT 'social',
    round_number INTEGER NOT NULL DEFAULT 1,
    current_challenge TEXT DEFAULT '',
    challenge_description TEXT DEFAULT '',
    voting_open INTEGER NOT NULL DEFAULT 0,
    tiebreaker TEXT,
    paused INTEGER NOT NULL DEFAULT 0,
    started_at TEXT,
    updated_at TEXT,
    last_event_at TEXT
);

CREATE TABLE IF NOT EXISTS participants (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    slug TEXT NOT NULL UNIQUE,
    name TEXT NOT NULL,
    username TEXT NOT NULL UNIQUE,
    title TEXT NOT NULL,
    game TEXT NOT NULL,
    color TEXT NOT NULL,
    pronouns TEXT NOT NULL,
    personality TEXT NOT NULL,
    traits TEXT NOT NULL,
    interests TEXT NOT NULL,
    strengths TEXT NOT NULL,
    weaknesses TEXT NOT NULL,
    social_prefs TEXT NOT NULL,
    goal TEXT NOT NULL,
    history TEXT NOT NULL,
    quote TEXT NOT NULL,
    strategy TEXT NOT NULL,
    voice TEXT NOT NULL,
    mood TEXT NOT NULL DEFAULT 'guarded',
    reputation INTEGER NOT NULL DEFAULT 50,
    skulls INTEGER NOT NULL DEFAULT 0,
    status TEXT NOT NULL DEFAULT 'active',
    online TEXT NOT NULL DEFAULT 'offline',
    activity TEXT NOT NULL DEFAULT '',
    private_thought TEXT NOT NULL DEFAULT '',
    stats TEXT NOT NULL,
    line_bank TEXT NOT NULL,
    sprite_dir TEXT NOT NULL,
    sprites TEXT NOT NULL,
    sociability REAL NOT NULL DEFAULT 0.5,
    boldness REAL NOT NULL DEFAULT 0.5,
    empathy REAL NOT NULL DEFAULT 0.5,
    chaos REAL NOT NULL DEFAULT 0.5,
    activity_rate REAL NOT NULL DEFAULT 0.5,
    joined_at TEXT NOT NULL,
    eliminated_at TEXT,
    eliminated_round INTEGER,
    last_action_at TEXT
);

CREATE TABLE IF NOT EXISTS relationships (
    a INTEGER NOT NULL,
    b INTEGER NOT NULL,
    type TEXT NOT NULL DEFAULT 'neutral',
    score INTEGER NOT NULL DEFAULT 0,
    trust INTEGER NOT NULL DEFAULT 0,
    notes TEXT NOT NULL DEFAULT '',
    updated_at TEXT NOT NULL,
    PRIMARY KEY (a, b)
);

CREATE TABLE IF NOT EXISTS conversations (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    type TEXT NOT NULL,
    title TEXT NOT NULL,
    participant_ids TEXT NOT NULL,
    created_by INTEGER,
    created_at TEXT NOT NULL,
    last_message_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS messages (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    conversation_id INTEGER NOT NULL,
    sender_id INTEGER,
    content TEXT NOT NULL,
    kind TEXT NOT NULL DEFAULT 'chat',
    meta TEXT NOT NULL DEFAULT '{}',
    created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS posts (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    participant_id INTEGER NOT NULL,
    content TEXT NOT NULL,
    likes TEXT NOT NULL DEFAULT '[]',
    comments TEXT NOT NULL DEFAULT '[]',
    tags TEXT NOT NULL DEFAULT '[]',
    kind TEXT NOT NULL DEFAULT 'post',
    created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS votes (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    round_number INTEGER NOT NULL,
    voter_id INTEGER NOT NULL,
    target_id INTEGER NOT NULL,
    kind TEXT NOT NULL DEFAULT 'skull',
    weight INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS rounds (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    number INTEGER NOT NULL,
    challenge TEXT NOT NULL DEFAULT '',
    status TEXT NOT NULL DEFAULT 'active',
    starfallen TEXT NOT NULL DEFAULT '[]',
    dismissed_id INTEGER,
    tiebreaker TEXT,
    vote_counts TEXT NOT NULL DEFAULT '{}',
    created_at TEXT NOT NULL,
    completed_at TEXT
);

CREATE TABLE IF NOT EXISTS announcements (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    title TEXT NOT NULL,
    body TEXT NOT NULL,
    kind TEXT NOT NULL DEFAULT 'host',
    author TEXT NOT NULL DEFAULT 'THE HOST',
    created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS events (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    type TEXT NOT NULL,
    title TEXT NOT NULL,
    description TEXT NOT NULL,
    active INTEGER NOT NULL DEFAULT 1,
    round_number INTEGER,
    meta TEXT NOT NULL DEFAULT '{}',
    created_at TEXT NOT NULL,
    ended_at TEXT
);

CREATE TABLE IF NOT EXISTS safety_keys (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    round_number INTEGER NOT NULL,
    location TEXT NOT NULL DEFAULT 'THE ATRIUM',
    status TEXT NOT NULL DEFAULT 'on_board',
    spawned_at TEXT NOT NULL,
    claim_due TEXT,
    claimed_by INTEGER,
    claimed_at TEXT,
    holder_id INTEGER,
    given_to INTEGER,
    given_at TEXT,
    used_on INTEGER,
    revealed_at TEXT
);

CREATE TABLE IF NOT EXISTS missions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    title TEXT NOT NULL,
    description TEXT NOT NULL,
    kind TEXT NOT NULL DEFAULT 'b_roll',
    target_id INTEGER,
    status TEXT NOT NULL DEFAULT 'active',
    reward TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL,
    completed_at TEXT
);

CREATE TABLE IF NOT EXISTS camera_log (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    kind TEXT NOT NULL,
    content TEXT NOT NULL,
    meta TEXT NOT NULL DEFAULT '{}',
    created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS audience_members (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    handle TEXT NOT NULL UNIQUE,
    label TEXT NOT NULL,
    color TEXT NOT NULL DEFAULT '#aaa',
    joined_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS audience_messages (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    sender_kind TEXT NOT NULL DEFAULT 'spectator',
    sender_id INTEGER,
    sender_handle TEXT NOT NULL,
    sender_name TEXT NOT NULL,
    sender_color TEXT NOT NULL DEFAULT '#aaa',
    content TEXT NOT NULL,
    meta TEXT NOT NULL DEFAULT '{}',
    created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS memories (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    participant_id INTEGER NOT NULL,
    kind TEXT NOT NULL,
    content TEXT NOT NULL,
    importance INTEGER NOT NULL DEFAULT 1,
    related_id INTEGER,
    created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS thoughts (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    participant_id INTEGER NOT NULL,
    content TEXT NOT NULL,
    mood TEXT NOT NULL DEFAULT 'guarded',
    created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS ai_log (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    participant_id INTEGER,
    action TEXT NOT NULL,
    mode TEXT NOT NULL,
    content TEXT NOT NULL,
    detail TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_messages_conversation ON messages(conversation_id, id);
CREATE INDEX IF NOT EXISTS idx_messages_created ON messages(created_at);
CREATE INDEX IF NOT EXISTS idx_audience_created ON audience_messages(created_at);
CREATE INDEX IF NOT EXISTS idx_posts_created ON posts(created_at);
CREATE INDEX IF NOT EXISTS idx_votes_round ON votes(round_number);
CREATE INDEX IF NOT EXISTS idx_memories_participant ON memories(participant_id, id);
CREATE INDEX IF NOT EXISTS idx_thoughts_participant ON thoughts(participant_id, id);
CREATE INDEX IF NOT EXISTS idx_relationships_a ON relationships(a);
CREATE INDEX IF NOT EXISTS idx_relationships_b ON relationships(b);
"""


class Database:
    def __init__(self, path: Path):
        self.path = path
        self.path.parent.mkdir(parents=True, exist_ok=True)
        self.lock = threading.RLock()
        self.conn = sqlite3.connect(str(path), check_same_thread=False, timeout=20)
        self.conn.row_factory = sqlite3.Row
        self.conn.execute("PRAGMA journal_mode=WAL")
        self.conn.execute("PRAGMA foreign_keys=ON")
        self.conn.executescript(SCHEMA)
        self.conn.commit()

    def execute(self, sql: str, params: Iterable[Any] = ()) -> sqlite3.Cursor:
        with self.lock:
            return self.conn.execute(sql, tuple(params))

    def executemany(self, sql: str, rows: Iterable[Iterable[Any]]) -> sqlite3.Cursor:
        with self.lock:
            return self.conn.executemany(sql, [tuple(row) for row in rows])

    def commit(self) -> None:
        with self.lock:
            self.conn.commit()

    def query(self, sql: str, params: Iterable[Any] = ()) -> list[sqlite3.Row]:
        with self.lock:
            return list(self.conn.execute(sql, tuple(params)).fetchall())

    def one(self, sql: str, params: Iterable[Any] = ()) -> sqlite3.Row | None:
        with self.lock:
            return self.conn.execute(sql, tuple(params)).fetchone()

    def transaction(self):
        return _Transaction(self)

    def close(self) -> None:
        with self.lock:
            self.conn.close()


class _Transaction:
    def __init__(self, db: Database):
        self.db = db

    def __enter__(self):
        self.db.lock.acquire()
        self.db.conn.execute("BEGIN IMMEDIATE")
        return self.db

    def __exit__(self, exc_type, exc, tb):
        try:
            if exc_type is None:
                self.db.conn.commit()
            else:
                self.db.conn.rollback()
        finally:
            self.db.lock.release()
        return False


def json_load(value: str | None, fallback: Any) -> Any:
    if not value:
        return fallback
    try:
        return json.loads(value)
    except (TypeError, ValueError):
        return fallback


def json_dump(value: Any) -> str:
    return json.dumps(value, ensure_ascii=False, separators=(",", ":"))
