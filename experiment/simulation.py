"""Personality-aware simulation output.

The site is fully playable without an AI key. In simulation mode this module
writes dialogue from each contestant's own voice bank, current mood, memories and
relationships. It deliberately avoids one shared pool of lines: every character
has distinct vocabulary, syntax and conversational habits.
"""
from __future__ import annotations

import random
from collections import deque
from typing import Any

MOODS = ["hopeful", "steady", "guarded", "anxious", "irritated", "amused", "lonely", "determined", "numb"]

MOOD_FRAGMENTS = {
    "hopeful": ["Maybe this can still turn into something good.", "I want to believe that."],
    "steady": ["I'm here. That's enough for now.", "No need to rush."],
    "guarded": ["I'm not saying everything I'm thinking.", "Let's keep this between us."],
    "anxious": ["I keep feeling like I'm missing something.", "My brain won't slow down."],
    "irritated": ["I'm trying not to make this a bigger thing.", "This is getting on my nerves."],
    "amused": ["Okay, that was a little funny.", "I refuse to admit how funny that was."],
    "lonely": ["It's quieter than I expected.", "I don't hate being alone. I just noticed it."],
    "determined": ["I'm not done yet.", "I know what I want to do."],
    "numb": ["I don't have a strong opinion right now.", "I'm just watching."],
}

OPENERS = [
    "okay, listen.",
    "real talk.",
    "i keep thinking about this.",
    "this is going to sound strange.",
    "quick thought.",
    "can i say something?",
    "i don't know if this matters.",
    "for what it's worth.",
]

SIGNOFFS = [
    "that's all.",
    "i don't know.",
    "anyway.",
    "just wanted to put that somewhere.",
    "you don't have to answer.",
    "we can talk later.",
    "i'm going to stop talking now.",
]

REPLY_ACKS = {
    "question": ["that's a fair question.", "i've been asking myself that.", "depends what you mean."],
    "positive": ["i'm glad you said that.", "that helps more than you know.", "okay. i can work with that."],
    "negative": ["i hear you.", "that's not what i wanted to hear.", "i don't think it's that simple."],
    "neutral": ["yeah.", "mm.", "i was thinking the same thing.", "that tracks."],
}


def _fill(text: str, target: str = "", other: str = "", event: str = "") -> str:
    return (
        text.replace("{target}", target or "someone")
        .replace("{other}", other or "someone else")
        .replace("{event}", event or "the experiment")
    )


def _sentiment(text: str) -> str:
    low = text.lower()
    if "?" in low:
        return "question"
    if any(word in low for word in ["hate", "angry", "stupid", "liar", "wrong", "shut up", "betray", "idiot", "suspicious"]):
        return "negative"
    if any(word in low for word in ["thanks", "thank", "love", "glad", "good", "kind", "nice", "okay", "hope", "agree"]):
        return "positive"
    return "neutral"


class TextEngine:
    def __init__(self, seed: int | None = None):
        self.rng = random.Random(seed)
        self.recent: deque[str] = deque(maxlen=220)

    def _choose(self, values: list[str] | tuple[str, ...], fallback: str = "") -> str:
        values = [v for v in values if v]
        if not values:
            return fallback
        # Prefer something the experiment has not said recently.
        for _ in range(18):
            choice = self.rng.choice(values)
            if choice not in self.recent:
                return choice
        return self.rng.choice(values)

    def _remember(self, text: str) -> str:
        self.recent.append(text)
        return text

    def reply(
        self,
        persona: dict[str, Any],
        last_message: str,
        target: str,
        other: str = "",
        event: str = "",
        mood: str = "steady",
        dm: bool = False,
    ) -> str:
        bank = persona["line_bank"]
        sentiment = _sentiment(last_message)
        pool = list(bank.get("reply", []))
        ack = self._choose(REPLY_ACKS.get(sentiment, REPLY_ACKS["neutral"]))
        core = self._choose(pool, "I don't know what to say to that.")
        pieces = []
        if self.rng.random() < 0.34:
            pieces.append(ack)
        if dm and self.rng.random() < 0.45:
            pieces.append(f"{target},")
        pieces.append(_fill(core, target, other, event))
        if self.rng.random() < 0.3:
            pieces.append(self._choose(MOOD_FRAGMENTS.get(mood, MOOD_FRAGMENTS["steady"])))
        text = " ".join(pieces)
        if self.rng.random() < 0.12:
            text = f"{self._choose(SIGNOFFS)} {text}"
        return self._remember(text)

    def initiate(
        self,
        persona: dict[str, Any],
        channel: str,
        target: str,
        other: str = "",
        event: str = "",
        mood: str = "steady",
        topic: str = "",
    ) -> str:
        bank = persona["line_bank"]
        if channel == "gossip":
            core = self._choose(bank.get("gossip", []), "I heard something about {target}.")
        elif channel == "conflict":
            core = self._choose(bank.get("conflict", []), "We need to talk.")
        elif channel == "alliance":
            core = self._choose(bank.get("alliance", []), "I think we should work together.")
        elif channel == "post":
            core = self._choose(bank.get("feed", []), "Still here.")
        elif channel == "thought":
            core = self._choose(bank.get("thoughts", []), "I'm not sure what I think yet.")
        elif channel == "dm":
            core = self._choose(bank.get("public", []) + bank.get("reply", []), "Hey. Do you have a minute?")
        else:
            core = self._choose(bank.get("public", []), "I'm still here.")
        if channel not in ("post", "thought") and self.rng.random() < 0.24:
            core = f"{self._choose(OPENERS)} {core}"
        if channel == "dm" and self.rng.random() < 0.38:
            core = f"{target}: {core}"
        if channel == "gossip" and other and self.rng.random() < 0.4:
            core += f" And {other} is involved. That's the part I keep thinking about."
        if event and channel in ("public", "dm", "post") and self.rng.random() < 0.28:
            core += f" {self._choose(['The challenge is making everyone strange.', 'That announcement is still stuck in my head.', 'I keep looking at the board after what happened.'])}"
        if topic and channel in ("post", "dm", "public") and self.rng.random() < 0.2:
            core += f" It reminds me of {topic}."
        if channel not in ("post", "thought") and self.rng.random() < 0.18:
            core += f" {self._choose(MOOD_FRAGMENTS.get(mood, MOOD_FRAGMENTS['steady']))}"
        return self._remember(_fill(core, target, other, event))

    def thought(self, persona: dict[str, Any], target: str, other: str = "", event: str = "", mood: str = "guarded") -> str:
        bank = persona["line_bank"]
        core = self._choose(bank.get("thoughts", []), "I need to keep my guard up.")
        if target and self.rng.random() < 0.6:
            core = _fill(core, target, other, event)
        else:
            core = _fill(core, "someone", "someone else", event)
        if self.rng.random() < 0.35:
            core += f" {self._choose(MOOD_FRAGMENTS.get(mood, MOOD_FRAGMENTS['guarded']))}"
        return self._remember(core)

    def comment(self, persona: dict[str, Any], post_text: str, mood: str = "steady") -> str:
        sentiment = _sentiment(post_text)
        if sentiment == "question":
            return self._remember(self._choose([
                "honestly? i don't know yet.",
                "ask me again after the next round.",
                "i've been wondering the same thing.",
            ]))
        if sentiment == "negative":
            return self._remember(self._choose([
                "this is exactly what i was worried about.",
                "yeah. that's not nothing.",
                "i don't like how true this is.",
            ]))
        return self._remember(self._choose([
            "this is a good way to put it.",
            "noted. genuinely.",
            "i needed to read that.",
            "you're more perceptive than you let on.",
        ]))

    def relationship_note(self, persona: dict[str, Any], target: str, positive: bool) -> str:
        if positive:
            return self._remember(self._choose([
                f"I think {target} is more trustworthy than I expected.",
                f"{target} actually listened. That matters.",
                f"I wouldn't mind having {target} in my corner.",
            ]))
        return self._remember(self._choose([
            f"I'm going to remember what {target} did.",
            f"{target} is not safe.",
            f"I don't trust {target}'s version of events.",
        ]))
