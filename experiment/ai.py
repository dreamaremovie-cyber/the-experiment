"""Optional server-side AI writer.

The project runs without any external service. When an OpenAI-compatible key is
present, this module is used to write dialogue for a subset of bot actions. The
key never reaches the browser. Every call is rate limited and failures fall back
to the local persona simulation.
"""
from __future__ import annotations

import json
import os
import time
import urllib.error
import urllib.request
from collections import deque
from typing import Any


class AIWriter:
    def __init__(self) -> None:
        self.api_key = os.environ.get("OPENAI_API_KEY", "").strip()
        self.base_url = os.environ.get("OPENAI_BASE_URL", "https://api.openai.com/v1").rstrip("/")
        self.model = os.environ.get("AI_MODEL", "gpt-4o-mini")
        self.enabled = os.environ.get("AI_ENABLED", "auto").lower() not in ("0", "false", "off", "no")
        self.global_limit = int(os.environ.get("AI_RATE_LIMIT_PER_MINUTE", "24"))
        self.per_bot_seconds = int(os.environ.get("AI_BOT_COOLDOWN_SECONDS", "75"))
        self.calls: deque[float] = deque()
        self.last_bot_call: dict[int, float] = {}
        self.last_error = ""

    @property
    def active(self) -> bool:
        return bool(self.api_key and self.enabled)

    @property
    def mode(self) -> str:
        return "AI" if self.active else "SIMULATION"

    def _allowed(self, participant_id: int) -> bool:
        if not self.active:
            return False
        now = time.time()
        while self.calls and now - self.calls[0] > 60:
            self.calls.popleft()
        if len(self.calls) >= self.global_limit:
            return False
        if now - self.last_bot_call.get(participant_id, 0) < self.per_bot_seconds:
            return False
        return True

    def _mark(self, participant_id: int) -> None:
        now = time.time()
        self.calls.append(now)
        self.last_bot_call[participant_id] = now

    def generate(
        self,
        persona: dict[str, Any],
        channel: str,
        target_name: str,
        recent_messages: list[str],
        memories: list[str],
        event: str,
        mood: str,
        relationships: list[str],
    ) -> str | None:
        if not self._allowed(int(persona["id"])):
            return None
        self._mark(int(persona["id"]))
        system = (
            "You are writing dialogue for a fictional social-experiment website. "
            "Stay in character. Write one natural social message, 1-3 short sentences. "
            "No narration, no quotation marks around the whole message, no stage directions. "
            "Do not mention being an AI. Do not use slurs or sexual content. "
            "The character can be wrong, petty, kind, evasive or contradictory."
        )
        payload = {
            "character": {
                "name": persona["name"],
                "title": persona["title"],
                "personality": persona["personality"],
                "voice": persona["voice"],
                "goal": persona["goal"],
                "mood": mood,
                "strategy": persona["strategy"],
                "interests": persona["interests"],
                "weaknesses": persona["weaknesses"],
            },
            "channel": channel,
            "addressing": target_name,
            "current_event": event,
            "recent_messages": recent_messages[-8:],
            "memories": memories[-6:],
            "relationships": relationships[-8:],
            "instruction": (
                "Write the next message in this character's distinct voice. "
                "React to the context if relevant, but do not force a reaction. "
                "Do not repeat lines from recent messages."
            ),
        }
        body = {
            "model": self.model,
            "temperature": 0.95,
            "max_tokens": 140,
            "messages": [
                {"role": "system", "content": system},
                {"role": "user", "content": json.dumps(payload, ensure_ascii=False)},
            ],
        }
        request = urllib.request.Request(
            f"{self.base_url}/chat/completions",
            data=json.dumps(body).encode("utf-8"),
            headers={
                "Authorization": f"Bearer {self.api_key}",
                "Content-Type": "application/json",
                "User-Agent": "TheExperiment/1.0",
            },
            method="POST",
        )
        try:
            with urllib.request.urlopen(request, timeout=25) as response:
                data = json.load(response)
            text = data["choices"][0]["message"]["content"].strip()
            text = text.strip().strip('"').strip()
            if len(text) < 2 or len(text) > 600:
                return None
            self.last_error = ""
            return text
        except urllib.error.HTTPError as error:
            self.last_error = f"HTTP {error.code}"
            try:
                self.last_error += f": {error.read(240).decode('utf-8', 'replace')}"
            except Exception:  # noqa: BLE001
                pass
            return None
        except Exception as error:  # noqa: BLE001
            self.last_error = str(error)
            return None
