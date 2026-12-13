"""Core experiment engine: storage, social simulation, votes and host controls."""
from __future__ import annotations

import json
import os
import random
import re
import secrets
import threading
import time
from collections import Counter, defaultdict
from datetime import datetime, timezone, timedelta
from pathlib import Path
from typing import Any

from .ai import AIWriter
from .db import Database, json_dump, json_load, utcnow
from .personas import PERSONAS, persona_by_slug
from .simulation import MOODS, TextEngine

ROOT = Path(__file__).resolve().parent.parent
MANIFEST_PATH = ROOT / "public" / "assets" / "sprites" / "manifest.json"

RULES_TEXT = """FORMAT: STARFALLEN

At the end of each round, the top 3 skulled on the board become STARFALLEN.
The most-voted person is dismissed, as usual.
But the other 2 will nominate 2 people for a tiebreaker at the end of an even round.
Round 1 would end with the top 3 skulled. Round 2 would end with the 2 participants entering a tiebreaker.
When someone enters a tiebreaker, their profile card will alternate red and black. The cards will alternate back and forth until the person selected with the red card is dismissed.
This will continue until 9 people are left — the jury stage.

SAFETY KEYS
Keys appear on the board at random intervals. The top 3 skulled always know exactly when.
A contestant who reaches a key may keep it or give it away. Nobody sees who holds it until the round closes.
If the holder is the most-skulled when the round ends, the board announces "PARTICIPANT (number) IS SAFE" and the next most-skulled is dismissed instead.

THE JURY
At nine, Starfallen ends. The lights turn yellow.
Each jury round eliminates the most-skulled contestant. The board announces "PARTICIPANT (number) IS JURY NUMBER (number)", and that name joins the jury.
This continues until only two remain.
At the final two, the jury casts one skull each. The finalist with the most jury skulls is dismissed. The last name standing wins.

There is no trial. The board is the only verdict.
The experiment does not care who deserves to survive. It only counts."""

CHALLENGES = [
    ("THE GLASS ATRIUM", "Thirty people. One room. Find a secret that someone is willing to trade before the lights dim."),
    ("MIRROR PROTOCOL", "Each contestant receives a private statement about another contestant. Determine whether it is true, planted, or both."),
    ("THE QUIET HOUR", "For one hour, every public message must be about someone else. The room decides who is being honest."),
    ("SIGNAL LOSS", "Half of the contestants lose access to the public feed. The other half must describe what happened."),
    ("THE LOYALTY INDEX", "Rank the people you would trust with a secret. The board will publish the bottom five."),
    ("DEAD AIR", "The experiment goes silent. Anyone who speaks first claims the room's attention — and its suspicion."),
    ("THE OFFER", "A private advantage is offered to two contestants. They may share it, trade it, or lie about it."),
    ("RED THREAD", "Find the connection between two contestants that nobody else has noticed."),
    ("THE UNWRITTEN RULE", "One rule is missing from the board. The first person to name it gains an advantage."),
    ("THE LAST LIGHT", "Survive twenty minutes without forming a new alliance. Existing loyalties will be tested."),
]

# Severity: 1 = unsettling, 2 = dangerous, 3 = crisis-level.
TWISTS = [
    ("DOUBLE EXPOSURE", "For this round, every private message involving a starfallen contestant may be quoted in public.", 2),
    ("THE SKULL MULTIPLIER", "The first vote cast after the announcement counts twice. The room will not know whose.", 2),
    ("GLASS DOOR", "One eliminated contestant is allowed one final public message. No one knows who will receive it.", 1),
    ("THE SILENT TABLE", "Alliances formed this round create no formal record. Only memories remain.", 1),
    ("RED LIGHT", "The next tiebreaker begins with the red card. The room will see who is selected.", 2),
    ("THE HOST'S FAVOR", "The next contestant to receive three skulls is protected until the following round.", 2),
    ("A KEY IN THE DARK", "A safety key has been seeded into the room early. The top three are told first.", 2),
    ("THE WITNESS", "One private thread will be read aloud at the next venue. The room can hear every word.", 3),
    ("THE SCAPEGOAT", "The next contestant to speak publicly receives two extra skulls from the board.", 2),
    ("THE LONG NIGHT", "Venue lights stay red. Anyone who leaves the venue before it ends gains a skull.", 1),
    ("THE SPLIT", "Every alliance must publicly name one member it would sacrifice. Refusal adds a skull to all of them.", 3),
    ("THE RETURN", "A previous dismissal is replayed on the board. No one returns, but the room remembers who voted.", 2),
    ("THE MIRROR KEY", "A second key appears. It can only be given away, never kept.", 2),
    ("THE COUNT", "The board publishes only the dismissed name this round. Everyone else keeps their skulls secret.", 1),
]

CRISES = [
    ("THE ROOM SHRINKS", "The venue seals three exits. The board adds a skull to every contestant who has not spoken in the last hour.", 3),
    ("THE LIST", "A list of five names appears on the venue screen. Every name on it gains two skulls immediately.", 3),
    ("THE BLOOD KEY", "A key appears in the center of the venue. The first person to take it also receives two skulls.", 3),
    ("THE VERDICT", "The board names one contestant as the round's default dismissal. They can only be saved by a key.", 3),
    ("THE PANIC", "All private threads are opened to the venue for one minute. Every secret spoken becomes public record.", 3),
    ("THE DROUGHT", "No one may vote for the most-skulled contestant. The room must choose a new target or the board chooses for them.", 3),
    ("THE REPLACEMENT", "The dismissed contestant's vote is transferred to the person they trusted most. That person now holds two votes.", 3),
    ("THE COUNTDOWN", "A dismissal clock appears over the venue. If the room cannot name a target before it ends, two people are dismissed.", 3),
    ("THE FRACTURE", "Every alliance is publicly listed on the wall. Members may leave, but leaving costs them a skull.", 3),
    ("THE BLACKOUT", "The venue goes dark. The board records every whisper for the rest of the round and plays it back at the close.", 3),
    ("THE DOUBLE BOARD", "Two names will be dismissed this round. The second is chosen by the starfallen.", 3),
    ("THE LAST WARNING", "The board announces that the next tiebreaker will not use cards. It will use a live vote from the venue.", 3),
]

DILEMMAS = [
    ("THE SHARED KEY", "One key is on the table. The venue must decide who keeps it. If they cannot agree, the key is destroyed and everyone gains a skull.", "Agree on one holder or the key is destroyed."),
    ("THE DOOR", "The venue can open one door. Behind it is a key — or a name. The room chooses together.", "Choose the door: KEY or NAME."),
    ("THE SILENCE", "The venue must stay completely silent for one minute. Any public message fails the dilemma for everyone.", "Keep the venue silent."),
    ("THE SACRIFICE", "The venue can protect one contestant from the next dismissal. Someone must volunteer to take their place.", "Name a protected contestant."),
    ("THE TRADE", "Two contestants must swap their skull totals. The venue chooses the pair.", "Choose two names to swap."),
    ("THE HONEST HOUR", "Every contestant must confess one true thing. If anyone lies and is caught, the whole venue gains a skull.", "Confess and survive the read."),
    ("THE ROPE", "The venue can pull one name back from the edge — or push one name forward. The room votes as a group.", "Pull back or push forward."),
    ("THE FIRE", "A key is burning in the center of the venue. One person can save it. Everyone else loses their vote for the round.", "Save the key or let the votes stand."),
    ("THE JURY DOOR", "The venue may send one contestant straight to the jury early. That contestant cannot be dismissed this round.", "Send someone to the jury early."),
    ("THE COUNT", "The venue must guess how many skulls the top contestant has. A correct guess grants a key. A wrong guess adds one skull to everyone.", "Guess the top skull count."),
    ("THE MIRROR", "The venue must choose the contestant most likely to betray them all. That contestant gets a key and a target.", "Name the likely traitor."),
    ("THE LAST SEAT", "Only one contestant can be safe this round. The venue chooses who — and the board will remember who chose.", "Choose the safe contestant."),
]

MISSIONS = [
    {"title": "B-ROLL: THE ATRIUM", "description": "Fly the drone through the atrium and capture the room before it notices.", "kind": "b_roll", "reward": "Camera confidence"},
    {"title": "B-ROLL: A PRIVATE ARGUMENT", "description": "Find a private thread mid-argument and record the exact moment it turns.", "kind": "b_roll", "reward": "Juicy clip"},
    {"title": "B-ROLL: THE KEY CLAIM", "description": "Catch a safety key being taken. Do not reveal the holder.", "kind": "b_roll", "reward": "Board footage"},
    {"title": "B-ROLL: A FACE AT THE CLOSE", "description": "Record a contestant's reaction the moment a name is dismissed.", "kind": "b_roll", "reward": "Reaction shot"},
    {"title": "B-ROLL: THE VENUE", "description": "Get a wide shot of every contestant arriving at the venue for a live event.", "kind": "b_roll", "reward": "Venue establishing shot"},
    {"title": "INTERVIEW: THE QUIET ONE", "description": "Get a contestant with no public messages to say one sentence to the camera.", "kind": "interview", "reward": "Character beat"},
    {"title": "INTERVIEW: THE STARFALLEN", "description": "Record a top-three contestant talking about the board without naming names.", "kind": "interview", "reward": "Tension"},
    {"title": "STING: THE YELLOW LIGHT", "description": "Capture the moment the jury lights turn yellow.", "kind": "sting", "reward": "Finale sting"},
    {"title": "STING: THE RED CARD", "description": "Film the tiebreaker card as it lands on red.", "kind": "sting", "reward": "Tiebreaker sting"},
    {"title": "STING: THE LAST NAME", "description": "Capture the final dismissal and the one person left standing.", "kind": "sting", "reward": "Ending shot"},
]

CAMERA_LOCATIONS = [
    "THE ATRIUM", "THE GLASS HALL", "THE STAIRWELL", "THE VENUE FLOOR",
    "THE QUIET CORRIDOR", "THE OBSERVATION DECK", "THE BACK STAGE", "THE BOARD ROOM",
]

# The audience is not part of the experiment. Spectators never vote, never gain
# skulls, and are never dismissed. Dismissed contestants may join them — jury
# members are seated elsewhere and are excluded.
AUDIENCE_HANDLES = [
    ("static_saint", "STATIC SAINT", "#c98f8f"),
    ("vhs_prophet", "VHS PROPHET", "#d8b25a"),
    ("eighteen_doors", "EIGHTEEN DOORS", "#8fb7c9"),
    ("the_couch", "THE COUCH", "#b0a8d8"),
    ("lurker_09", "LURKER 09", "#7fa58f"),
    ("hope_fragment", "HOPE FRAGMENT", "#d8c9a0"),
    ("channel_zero", "CHANNEL ZERO", "#c9a0b7"),
    ("not_on_the_list", "NOT ON THE LIST", "#9aa6c9"),
    ("glasshouse", "GLASSHOUSE", "#a8c9b7"),
    ("insomniac_04", "INSOMNIAC 04", "#c9b08f"),
    ("third_row", "THIRD ROW", "#8f9fc9"),
    ("camera_two", "CAMERA TWO", "#c98f9f"),
    ("red_frame", "RED FRAME", "#cf6a6a"),
    ("signal_noise", "SIGNAL NOISE", "#a0b7c9"),
    ("closed_circuit", "CLOSED CIRCUIT", "#b7a0c9"),
    ("the_other_viewer", "THE OTHER VIEWER", "#c9c0a0"),
]

AUDIENCE_LINES = {
    "observation": [
        "the way the board never explains itself is the whole show.",
        "i keep forgetting they can't hear us. then i remember they can't hear us.",
        "this room is one bad round away from something none of them come back from.",
        "everyone looks so calm on the wide shot. that's what gets me.",
        "you can tell who's lying by how long they wait before they type.",
        "i'd have been dismissed in round one. no notes.",
        "the quiet ones are always the ones i watch.",
        "this is better than anything on television and i hate that.",
    ],
    "board": [
        "the board is counting again.",
        "you can feel it when the votes open. even through a screen.",
        "three names. it's always three names.",
        "they all say they're not worried. none of them are sleeping.",
        "i want to know who voted first.",
        "the top three are already living in a different room than everyone else.",
    ],
    "dismissal": [
        "the moment the name goes up is always so quiet.",
        "i knew it. i hate that i knew it.",
        "somebody in that room is relieved right now and pretending not to be.",
        "the worst part is the profile card going dark.",
        "that name is going to be remembered by everyone left.",
        "they were in the room this morning. that's all i keep thinking.",
        "no trial. no defense. just the board.",
    ],
    "safe": [
        "the key actually saved them. i did not see that coming.",
        "the board said safe and the whole room shifted.",
        "somebody is going to resent that key for the rest of the experiment.",
        "a key is such a small thing to change a whole round.",
        "you could hear the room do the math.",
    ],
    "jury": [
        "yellow light. that means it's almost over.",
        "the jury is watching the people who are still in the room. that's the strange part.",
        "every jury round is one more name that gets to speak at the end.",
        "they're going to remember every skull when they vote.",
        "nine was always going to feel like a door closing.",
        "the lights stay yellow now. no more red until the finale.",
    ],
    "twist": [
        "the venue screen just changed and nobody in the room is breathing.",
        "twists always sound survivable until the room has to do one.",
        "there is no version of this where everyone walks out the same.",
        "they're all looking at each other now. that's how it starts.",
        "the host is not playing fair. that's the point.",
        "i would simply leave. i say, from my couch.",
    ],
    "crisis": [
        "okay the tone just changed. that's a crisis.",
        "the board is not waiting anymore.",
        "someone is going to break first.",
        "everyone in that room is doing the same math and getting different answers.",
        "this is the part where alliances stop being polite.",
        "i hope they're okay. i know they're not.",
    ],
    "dilemma": [
        "the whole room has to agree. that's never happening.",
        "cooperation under a clock is the funniest and worst thing.",
        "one refusal and everyone pays. that's the trick.",
        "they're going to argue until the venue decides for them.",
        "watch who speaks first. that's who's scared.",
        "if they hold this together i'll be genuinely impressed.",
    ],
    "finale": [
        "the jury gets the last skull. of course they do.",
        "one vote each. one name goes. one name stays.",
        "the last name standing is going to hear this room forever.",
        "i can't watch. i'm watching.",
        "after everything, it comes down to seven people in a row.",
        "say the name. end it.",
    ],
    "greeting": [
        "new here. what did i miss?",
        "i've been lurking since round one. finally made an account.",
        "the audience seats are awful and i'm never leaving.",
        "is it always like this? don't answer that.",
        "i came for the board. i stayed for the silences.",
    ],
}

AUDIENCE_ENDINGS = [
    "anyway. watching.",
    "that's all i've got.",
    "i'll be here.",
    "someone clip that.",
    "not saying it again.",
    "we'll see.",
]

DISMISSED_AUDIENCE_LINES = [
    "i'm out. i still think i was right.",
    "the board got me. i'm not going to pretend it didn't.",
    "watch the quiet one. i mean it.",
    "i was in that room ten minutes ago. it already feels like a different show.",
    "whoever's left: don't trust the person who agrees with you first.",
    "i want it on record that i saw this coming.",
    "being out is strange. i can see everything now.",
    "i told them. i told them and they voted anyway.",
    "i'm not bitter. i'm taking notes.",
    "the audience gets the truth. the room never did.",
    "whoever sits next to me, i'm not moving.",
    "they can keep the board. i keep the receipts.",
]

JURY_SIZE = 9
FINAL_TWO = 2


class Engine:
    def __init__(self, db_path: Path, host_code: str):
        self.db = Database(db_path)
        self.host_code = host_code.upper().strip()
        self.tokens: dict[str, float] = {}
        self.text = TextEngine()
        self.ai = AIWriter()
        self.lock = threading.RLock()
        self.running = True
        self.tick_seconds = float(os.environ.get("SIM_TICK_SECONDS", "7"))
        self.thread = threading.Thread(target=self._loop, name="experiment-simulation", daemon=True)
        self.manifest = json_load(MANIFEST_PATH.read_text(encoding="utf-8") if MANIFEST_PATH.exists() else "{}", {})
        self.seed_if_needed()
        self.thread.start()

    # ------------------------------------------------------------------
    # Bootstrapping
    # ------------------------------------------------------------------
    def seed_if_needed(self) -> None:
        row = self.db.one("SELECT COUNT(*) AS n FROM participants")
        if row and row["n"] == 30:
            self._seed_missions()
            self._seed_audience()
            if self._meta_get("camera") is None:
                self._meta_set("camera", {"enabled": False, "mode": "drone", "location": "THE ATRIUM"})
            if self._meta_get("drone") is None:
                self._meta_set("drone", {"location": "THE ATRIUM", "moving": False})
            return
        self.reset_experiment(announce=False)

    def reset_experiment(self, announce: bool = True) -> None:
        with self.db.transaction() as db:
            for table in [
                "ai_log", "thoughts", "memories", "events", "announcements",
                "rounds", "votes", "posts", "messages", "conversations",
                "relationships", "participants", "experiment", "meta",
                "safety_keys", "missions", "camera_log",
                "audience_members", "audience_messages",
            ]:
                db.execute(f"DELETE FROM {table}")
            db.execute("DELETE FROM sqlite_sequence")
            now = utcnow()
            db.execute(
                """INSERT INTO experiment
                (id, number, format, status, phase, round_number, current_challenge,
                 challenge_description, voting_open, paused, started_at, updated_at, last_event_at)
                VALUES (1, 1, 'STARFALLEN', 'active', 'social', 1, ?, ?, 0, 0, ?, ?, ?)""",
                (CHALLENGES[0][0], CHALLENGES[0][1], now, now, now),
            )
            for persona in PERSONAS:
                sprites = self.manifest.get(persona["slug"], [])
                db.execute(
                    """INSERT INTO participants
                    (slug, name, username, title, game, color, pronouns, personality,
                     traits, interests, strengths, weaknesses, social_prefs, goal, history,
                     quote, strategy, voice, mood, reputation, skulls, status, online,
                     activity, private_thought, stats, line_bank, sprite_dir, sprites,
                     sociability, boldness, empathy, chaos, activity_rate, joined_at)
                    VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)""",
                    (
                        persona["slug"], persona["name"], persona["username"], persona["title"],
                        persona["game"], persona["color"], persona["pronouns"], persona["personality"],
                        json_dump(persona["traits"]), json_dump(persona["interests"]),
                        json_dump(persona["strengths"]), json_dump(persona["weaknesses"]),
                        persona["social_prefs"], persona["goal"], persona["history"], persona["quote"],
                        persona["strategy"], persona["voice"], "guarded",
                        50 + random.randint(-4, 4), 0, "active", "offline", "arriving",
                        persona["line_bank"].get("thoughts", ["I need to watch this room."])[0],
                        json_dump({
                            "sociability": persona["sociability"], "boldness": persona["boldness"],
                            "empathy": persona["empathy"], "chaos": persona["chaos"],
                            "activity_rate": persona["activity_rate"],
                        }),
                        json_dump(persona["line_bank"]),
                        f"assets/sprites/{persona['slug']}/",
                        json_dump(sprites),
                        persona["sociability"], persona["boldness"], persona["empathy"],
                        persona["chaos"], persona["activity_rate"], now,
                    ),
                )
            self._seed_relationships(db)
            db.execute(
                "INSERT INTO conversations (type, title, participant_ids, created_by, created_at, last_message_at) VALUES ('public','THE ATRIUM','[]',NULL,?,?)",
                (now, now),
            )
            db.execute(
                "INSERT INTO rounds (number, challenge, status, created_at) VALUES (1, ?, 'active', ?)",
                (CHALLENGES[0][0], now),
            )
            db.execute(
                "INSERT INTO events (type, title, description, active, round_number, created_at) VALUES ('system', 'EXPERIMENT 001 LIVE', 'Thirty contestants. No trial. The board is open.', 1, 1, ?)",
                (now,),
            )
            db.execute(
                "INSERT INTO announcements (title, body, kind, author, created_at) VALUES (?, ?, 'system', 'THE HOST', ?)",
                ("WELCOME TO THE EXPERIMENT", "Experiment 001 — FORMAT: STARFALLEN. Thirty people have entered. The rules are simple; the people are not. Watch the board.", now),
            )
            db.execute("INSERT INTO meta (key, value) VALUES ('version', '1') ON CONFLICT(key) DO UPDATE SET value='1'")
            db.execute("INSERT INTO meta (key, value) VALUES ('created', ?) ON CONFLICT(key) DO UPDATE SET value=excluded.value", (now,))
        self._seed_initial_social()
        self._seed_missions(force=True)
        self._seed_audience(force=True)
        self._meta_set("jury_pool", [])
        self._meta_set("venue_active", None)
        self._meta_set("active_dilemma", None)
        self._meta_set("camera", {"enabled": False, "mode": "drone", "location": "THE ATRIUM"})
        self._meta_set("drone", {"location": "THE ATRIUM", "moving": False})
        if announce:
            self._announce("EXPERIMENT RESET", "The room has been reformed. Thirty fresh invitations were sent. The board begins again.", "system")

    def _seed_relationships(self, db: Database) -> None:
        now = utcnow()
        rows = db.query("SELECT id, slug, name, strategy, sociability FROM participants ORDER BY id")
        seed_pairs = {
            ("makoto-naegi", "kyoko-kirigiri"): (38, 18),
            ("aoi-asahina", "sakura-ogami"): (55, 30),
            ("mondo-owada", "kiyotaka-ishimaru"): (35, 14),
            ("hajime-hinata", "chiaki-nanami"): (45, 22),
            ("fuyuhiko-kuzuryu", "peko-pekoyama"): (52, 28),
            ("kaede-akamatsu", "shuichi-saihara"): (45, 20),
            ("kaito-momota", "maki-harukawa"): (38, 18),
            ("tenko-chabashira", "himiko-yumeno"): (44, 20),
            ("angie-yonaga", "himiko-yumeno"): (25, 8),
            ("byakuya-togami", "makoto-naegi"): (-18, -8),
            ("kokichi-oma", "kaito-momota"): (-35, -18),
            ("celestia-ludenberg", "toko-fukawa"): (-18, -9),
            ("nagito-komaeda", "hajime-hinata"): (12, 6),
            ("sonia-nevermind", "kazuichi-soda"): (15, 7),
            ("ibuki-mioda", "mikan-tsumiki"): (28, 12),
            ("miu-iruma", "kokichi-oma"): (-25, -14),
            ("maki-harukawa", "kokichi-oma"): (-35, -20),
            ("fuyuhiko-kuzuryu", "kazuichi-soda"): (20, 10),
            ("gundham-tanaka", "sonia-nevermind"): (18, 8),
            ("byakuya-togami", "celestia-ludenberg"): (8, 2),
            ("shuichi-saihara", "kokichi-oma"): (-12, -5),
            ("aoi-asahina", "makoto-naegi"): (22, 10),
        }
        by_slug = {row["slug"]: row for row in rows}
        for i, a in enumerate(rows):
            for b in rows[i + 1:]:
                key = (a["slug"], b["slug"])
                reverse = (b["slug"], a["slug"])
                if key in seed_pairs:
                    score, trust = seed_pairs[key]
                elif reverse in seed_pairs:
                    score, trust = seed_pairs[reverse]
                else:
                    compatibility = 1 - abs((a["sociability"] or 0.5) - (b["sociability"] or 0.5))
                    score = round((random.random() - 0.52) * 24 + compatibility * 4)
                    trust = round(score * 0.35 + random.randint(-5, 5))
                rel_type = self._type_for(score, trust)
                db.execute(
                    "INSERT INTO relationships (a,b,type,score,trust,notes,updated_at) VALUES (?,?,?,?,?,?,?)",
                    (a["id"], b["id"], rel_type, score, trust, "", now),
                )

    def _seed_initial_social(self) -> None:
        """A small amount of believable history so the room is alive on first load."""
        participants = self.db.query("SELECT * FROM participants ORDER BY id")
        by_name = {row["name"]: row for row in participants}
        now = utcnow()
        # A few opening posts.
        posters = [
            ("Kaede Akamatsu", "feed", 0),
            ("Kokichi Oma", "feed", 1),
            ("Mikan Tsumiki", "feed", 2),
            ("Byakuya Togami", "feed", 3),
            ("Ibuki Mioda", "feed", 4),
            ("Shuichi Saihara", "feed", 5),
            ("Aoi Asahina", "feed", 0),
            ("Nagito Komaeda", "feed", 1),
        ]
        for index, (name, channel, variant) in enumerate(posters):
            row = by_name.get(name)
            if not row:
                continue
            persona = self._persona_row(row)
            content = self._generate(persona, "post", "", "", "", "steady")
            self._insert_post(row["id"], content, now, likes=self._seed_likes(row["id"], participants))
            if index in (1, 4, 6):
                # let a couple of people comment on the newest post
                post = self.db.one("SELECT * FROM posts ORDER BY id DESC LIMIT 1")
                commenter = participants[(index + 7) % len(participants)]
                comment_persona = self._persona_row(commenter)
                comment = self.text.comment(comment_persona, content, commenter["mood"])
                self._insert_post_comment(post["id"], commenter["id"], comment, now)
        # Public atrium, seeded as a real conversation.
        public = self.db.one("SELECT * FROM conversations WHERE type='public' ORDER BY id LIMIT 1")
        public_speakers = [
            "Makoto Naegi", "Kyoko Kirigiri", "Kaede Akamatsu", "Kokichi Oma",
            "Aoi Asahina", "Shuichi Saihara", "Ibuki Mioda", "Maki Harukawa",
            "Hajime Hinata", "Chiaki Nanami", "Byakuya Togami", "Tenko Chabashira",
        ]
        other_names = ["the host", "the board", "the quiet ones", "the next vote"]
        last_speaker = ""
        for i, name in enumerate(public_speakers):
            row = by_name.get(name)
            if not row:
                continue
            persona = self._persona_row(row)
            if i == 0:
                content = self._generate(persona, "public", "", "", "", persona["mood"])
            else:
                recent = self._recent_messages(public["id"], 1)
                last = recent[0]["content"] if recent else ""
                target = last_speaker
                content = self.text.reply(persona, last, target, random.choice(other_names), "", persona["mood"])
            self._insert_message(public["id"], row["id"], content, now)
            last_speaker = name
        # Two private conversations and one group chat.
        dm_pairs = [("Hajime Hinata", "Chiaki Nanami"), ("Kaede Akamatsu", "Shuichi Saihara"), ("Mikan Tsumiki", "Ibuki Mioda")]
        for a_name, b_name in dm_pairs:
            a, b = by_name[a_name], by_name[b_name]
            conv = self._create_conversation("dm", f"{a['name']} & {b['name']}", [a["id"], b["id"]], a["id"], now)
            first = self.text.initiate(self._persona_row(a), "dm", b["name"], "", "", a["mood"])
            self._insert_message(conv, a["id"], first, now)
            reply = self.text.reply(self._persona_row(b), first, a["name"], "", "", b["mood"], dm=True)
            self._insert_message(conv, b["id"], reply, now)
        group_members = ["Kaede Akamatsu", "Shuichi Saihara", "Kaito Momota", "Maki Harukawa"]
        group_rows = [by_name[name] for name in group_members if name in by_name]
        if len(group_rows) >= 3:
            conv = self._create_conversation("group", "THE ONES WHO STAY", [row["id"] for row in group_rows], group_rows[0]["id"], now)
            for row in group_rows[:3]:
                persona = self._persona_row(row)
                content = self.text.initiate(persona, "dm", "everyone", "", "", persona["mood"])
                self._insert_message(conv, row["id"], content, now)
        # Immediate private thoughts.
        for name in ["Kyoko Kirigiri", "Kokichi Oma", "Maki Harukawa", "Kaede Akamatsu", "Nagito Komaeda", "Toko Fukawa"]:
            row = by_name.get(name)
            if row:
                self._insert_thought(row["id"], self.text.thought(self._persona_row(row), "the room", "", "", row["mood"]), now)
        self._set_online_states(initial=True)

    def _seed_likes(self, participant_id: int, participants: list[Any]) -> list[int]:
        others = [p["id"] for p in participants if p["id"] != participant_id]
        return random.sample(others, k=random.randint(1, 5))

    # ------------------------------------------------------------------
    # Persona / row helpers
    # ------------------------------------------------------------------
    def _persona_row(self, row: Any) -> dict[str, Any]:
        persona = dict(persona_by_slug(row["slug"]))
        persona["id"] = row["id"]
        persona["line_bank"] = json_load(row["line_bank"], persona["line_bank"])
        persona["sociability"] = row["sociability"]
        persona["mood"] = row["mood"]
        return persona

    def _participant(self, participant_id: int):
        return self.db.one("SELECT * FROM participants WHERE id=?", (participant_id,))

    def _name(self, participant_id: int | None) -> str:
        if not participant_id:
            return "THE HOST"
        row = self._participant(participant_id)
        return row["name"] if row else "UNKNOWN"

    def _slug_map(self) -> dict[str, Any]:
        return {row["slug"]: row for row in self.db.query("SELECT * FROM participants")}

    def _public_conversation(self) -> int:
        row = self.db.one("SELECT id FROM conversations WHERE type='public' ORDER BY id LIMIT 1")
        if row:
            return row["id"]
        now = utcnow()
        with self.db.lock:
            cur = self.db.execute("INSERT INTO conversations (type,title,participant_ids,created_at,last_message_at) VALUES ('public','THE ATRIUM','[]',?,?)", (now, now))
            self.db.commit()
            return cur.lastrowid

    def _recent_messages(self, conversation_id: int, limit: int = 8) -> list[dict[str, Any]]:
        rows = self.db.query(
            "SELECT * FROM messages WHERE conversation_id=? ORDER BY id DESC LIMIT ?",
            (conversation_id, limit),
        )
        return [dict(row) for row in reversed(rows)]

    def _find_dm(self, a: int, b: int):
        """Find the exact two-person thread between a and b.

        SQL LIKE on the JSON id list is unsafe because id 1 also matches 11,
        21, etc. Compare the parsed id sets instead.
        """
        wanted = {a, b}
        for row in self.db.query("SELECT * FROM conversations WHERE type='dm' ORDER BY id DESC"):
            if set(json_load(row["participant_ids"], [])) == wanted:
                return row
        return None

    # ------------------------------------------------------------------
    # Writes and memory
    # ------------------------------------------------------------------
    def _bump_version(self) -> None:
        with self.db.lock:
            self.db.execute(
                "INSERT INTO meta (key,value) VALUES ('version','1') ON CONFLICT(key) DO UPDATE SET value=CAST(CAST(value AS INTEGER)+1 AS TEXT)"
            )
            self.db.commit()

    def version(self) -> int:
        row = self.db.one("SELECT value FROM meta WHERE key='version'")
        return int(row["value"]) if row else 1

    # ------------------------------------------------------------------
    # Meta, safety keys, venue, jury and camera helpers
    # ------------------------------------------------------------------
    def _meta_get(self, key: str, default: Any = None) -> Any:
        row = self.db.one("SELECT value FROM meta WHERE key=?", (key,))
        if not row:
            return default
        return json_load(row["value"], default)

    def _meta_set(self, key: str, value: Any) -> None:
        with self.db.lock:
            self.db.execute(
                "INSERT INTO meta (key,value) VALUES (?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value",
                (key, json_dump(value)),
            )
            self.db.commit()

    def _iso_after(self, seconds: float) -> str:
        return (datetime.now(timezone.utc) + timedelta(seconds=seconds)).isoformat(timespec="seconds")

    def _in_room_participants(self) -> list[Any]:
        return self.db.query("SELECT * FROM participants WHERE status IN ('active','jury') ORDER BY id")

    def _top_skulled_rows(self, limit: int = 3) -> list[Any]:
        rows = self.db.query(
            "SELECT * FROM participants WHERE status='active' AND skulls > 0 ORDER BY skulls DESC, reputation DESC LIMIT ?",
            (limit,),
        )
        if rows:
            return rows
        return self.db.query("SELECT * FROM participants WHERE status='active' ORDER BY RANDOM() LIMIT ?", (limit,))

    # -- Safety keys ---------------------------------------------------
    def spawn_key(self, location: str | None = None) -> dict[str, Any]:
        exp = self.db.one("SELECT status, round_number, phase FROM experiment WHERE id=1")
        if not exp or exp["status"] != "active":
            return {"ok": False, "error": "Keys only appear while Starfallen is active."}
        round_number = int(exp["round_number"])
        active = self.db.query("SELECT * FROM participants WHERE status='active'")
        if len(active) <= JURY_SIZE:
            return {"ok": False, "error": "The board is too small for keys."}
        existing = self.db.one("SELECT COUNT(*) AS n FROM safety_keys WHERE round_number=? AND status IN ('on_board','held')", (round_number,))
        if existing and existing["n"] >= 3:
            return {"ok": False, "error": "The board is already holding three keys."}
        site = (location or random.choice(CAMERA_LOCATIONS)).strip()[:60].upper()
        now = utcnow()
        due = self._iso_after(random.uniform(6, 18))
        with self.db.lock:
            cur = self.db.execute(
                "INSERT INTO safety_keys (round_number, location, status, spawned_at, claim_due) VALUES (?,?, 'on_board', ?, ?)",
                (round_number, site, now, due),
            )
            self.db.commit()
        key_id = cur.lastrowid
        top = self._top_skulled_rows(3)
        for row in top:
            self._add_memory(row["id"], "key", f"A safety key will surface at {site} at {due[11:16]} UTC. The top three were told.", 7, key_id)
            self._insert_thought(row["id"], f"A key. {site}. I know when. No one else does.")
            self._set_mood(row["id"], "determined", "A key is coming.")
        self._event("key", "SAFETY KEY ON THE BOARD", f"A key has appeared at {site}. The top three know when it can be taken.", {"key_id": key_id, "round": round_number, "location": site})
        self._announce("A KEY IS ON THE BOARD", f"A safety key has appeared at {site}. The most-skulled three were told the exact moment it can be claimed.", "system", "THE BOARD", add_event=False)
        self._bump_version()
        return {"ok": True, "key_id": key_id, "location": site, "claim_due": due, "informed": [r["id"] for r in top]}

    def _bot_drive_keys(self) -> None:
        """Contestants claim keys on their own; holders may pass them to allies."""
        now = utcnow()
        keys = self.db.query("SELECT * FROM safety_keys WHERE status='on_board' AND claim_due IS NOT NULL AND claim_due <= ?", (now,))
        if not keys:
            return
        top = self._top_skulled_rows(3)
        for key in keys:
            candidates = top or self._active_participants()
            if not candidates:
                continue
            claimant = random.choice(candidates)
            holder = claimant
            active = self._active_participants()
            allies = []
            for other in active:
                if other["id"] == claimant["id"]:
                    continue
                rel = self._rel(claimant["id"], other["id"])
                if rel and (rel["score"] >= 32 or rel["type"] in ("alliance", "friendship", "romantic")):
                    allies.append(other)
            if allies and random.random() < 0.55:
                holder = random.choice(allies)
            given = holder["id"] != claimant["id"]
            with self.db.lock:
                self.db.execute(
                    "UPDATE safety_keys SET status='held', claimed_by=?, claimed_at=?, holder_id=?, given_to=?, given_at=? WHERE id=?",
                    (claimant["id"], now, holder["id"], holder["id"] if given else None, now if given else None, key["id"]),
                )
                self.db.commit()
            self._add_memory(claimant["id"], "key", f"I reached the key at {key['location']}. I {'gave it to ' + holder['name'] if given else 'kept it'}.", 9, key["id"])
            if given:
                self._add_memory(holder["id"], "key", f"{claimant['name']} gave me a safety key. No one else knows.", 9, key["id"])
                self._insert_thought(holder["id"], "I have a key. If the board comes for me, it will not land.")
                self._insert_thought(claimant["id"], f"I gave the key to {holder['name']}. They had better remember.")
                self._announce("A KEY CHANGES HANDS", "A safety key has been claimed. The room will not learn who holds it until the round closes.", "system", "THE BOARD", add_event=False)
            else:
                self._insert_thought(holder["id"], "I have the key. No one knows.")
            self._set_mood(holder["id"], "determined", "The key is mine.")
        self._bump_version()

    def give_key(self, key_id: int, target_id: int) -> dict[str, Any]:
        key = self.db.one("SELECT * FROM safety_keys WHERE id=?", (key_id,))
        if not key or key["status"] != "held":
            return {"ok": False, "error": "That key is not currently held."}
        target = self._participant(target_id)
        if not target or target["status"] not in ("active", "jury"):
            return {"ok": False, "error": "That contestant is not in the room."}
        now = utcnow()
        with self.db.lock:
            self.db.execute("UPDATE safety_keys SET holder_id=?, given_to=?, given_at=? WHERE id=?", (target_id, target_id, now, key_id))
            self.db.commit()
        self._add_memory(target_id, "key", "A safety key was placed in my hands. No one else knows.", 9, key_id)
        self._insert_thought(target_id, "Someone gave me a key. I need to decide what that means.")
        self._bump_version()
        return {"ok": True, "holder": target["name"]}

    def _public_keys(self, host: bool = False) -> list[dict[str, Any]]:
        round_number = self._round_number()
        rows = self.db.query("SELECT * FROM safety_keys WHERE round_number=? ORDER BY id DESC", (round_number,))
        keys: list[dict[str, Any]] = []
        for row in rows:
            status = row["status"]
            if not host and status == "expired":
                continue
            item = {
                "id": row["id"], "status": status, "location": row["location"],
                "spawned_at": row["spawned_at"], "claimed_at": row["claimed_at"],
                "holder_id": row["holder_id"],
                "holder_name": self._name(row["holder_id"]) if row["holder_id"] else "",
                "used_on": row["used_on"],
                "used_on_name": self._name(row["used_on"]) if row["used_on"] else "",
                "revealed_at": row["revealed_at"], "round": row["round_number"],
            }
            if not host:
                item.pop("holder_id", None)
                item.pop("holder_name", None)
            keys.append(item)
        return keys

    def _resolve_safety_keys(self, ranking: list[tuple[int, int]], round_number: int) -> list[int]:
        """Play any keys held by the top of the board, then expire the rest."""
        safe_ids: list[int] = []
        for pid, _count in ranking[:3]:
            row = self.db.one(
                "SELECT * FROM safety_keys WHERE round_number=? AND holder_id=? AND status='held'",
                (round_number, pid),
            )
            if not row:
                continue
            now = utcnow()
            with self.db.lock:
                self.db.execute("UPDATE safety_keys SET status='used', used_on=?, revealed_at=? WHERE id=?", (pid, now, row["id"]))
                self.db.commit()
            safe_ids.append(pid)
            self._announce(
                f"PARTICIPANT {pid} IS SAFE",
                f"The key held by {self._name(pid)} has been played. {self._name(pid)} is safe. The board must choose again.",
                "safety", "THE BOARD", add_event=False,
            )
            self._event("safety", f"PARTICIPANT {pid} IS SAFE", f"{self._name(pid)} used a safety key at the close.", {"participant_id": pid, "round": round_number})
            self._add_memory(pid, "safety", "I used the safety key. I survived the board this round.", 10)
        with self.db.lock:
            self.db.execute("UPDATE safety_keys SET status='expired' WHERE round_number=? AND status IN ('held','on_board')", (round_number,))
            self.db.commit()
        return safe_ids

    # -- Venue, crisis and dilemma -------------------------------------
    def _gather_venue(self, title: str, description: str, severity: int = 2, kind: str = "live_event") -> dict[str, Any]:
        venue = {"title": title, "description": description, "severity": int(severity), "kind": kind, "at": utcnow()}
        self._meta_set("venue_active", venue)
        people = self._in_room_participants()
        mood_pool = ["anxious", "guarded"] if severity >= 3 else (["guarded", "determined"] if severity == 2 else ["curious", "guarded"])
        for row in people:
            self._add_memory(row["id"], "venue", f"The venue gathered for {title}. {description}", 5 + severity)
            self._set_mood(row["id"], random.choice(mood_pool), f"{title} reached the venue.")
        posters = random.sample(people, min(len(people), 3 + severity))
        for row in posters:
            persona = self._persona_row(row)
            content = self._generate(persona, "post", title, description, "", "tense" if severity >= 2 else "steady")
            self._insert_post(row["id"], content, None, likes=self._seed_likes(row["id"], people))
        if kind == "crisis":
            marked = random.sample(people, min(len(people), severity))
            for row in marked:
                with self.db.lock:
                    self.db.execute("UPDATE participants SET skulls = skulls + 1 WHERE id=?", (row["id"],))
                    self.db.commit()
                self._add_memory(row["id"], "crisis", f"The crisis marked me: {title}.", 8)
            self._announce("THE BOARD HAS MARKED NAMES", f"{len(marked)} contestants received a skull during {title}. The board is no longer waiting.", "crisis", "THE BOARD", add_event=False)
        if kind == "dilemma":
            self._meta_set("active_dilemma", {"title": title, "description": description, "prompt": description, "created_at": utcnow()})
        self._event(kind, title, description, {"severity": severity, "venue": True})
        self._announce(f"VENUE: {title}", f"Every contestant has arrived at the venue. {description}", "system", "THE BOARD", add_event=False)
        self._audience_react("crisis" if kind == "crisis" else "dilemma" if kind == "dilemma" else "twist", target=title, count=2 + (severity >= 3))
        self._bump_version()
        return venue

    def _resolve_dilemma(self, success: bool, resolution: str = "") -> dict[str, Any]:
        active = self._meta_get("active_dilemma")
        if not active:
            return {"ok": False, "error": "No dilemma is currently open."}
        people = self._in_room_participants()
        if success:
            self._announce("DILEMMA RESOLVED", f"{active.get('title')} — the venue held. {resolution or 'They worked together.'}", "system", "THE BOARD", add_event=False)
            for row in people[:3]:
                self._set_mood(row["id"], "determined", "We held the line.")
        else:
            marked = random.sample(people, min(len(people), 3))
            for row in marked:
                with self.db.lock:
                    self.db.execute("UPDATE participants SET skulls = skulls + 1 WHERE id=?", (row["id"],))
                    self.db.commit()
                self._add_memory(row["id"], "dilemma", f"{active.get('title')} failed. The board marked me.", 9)
            self._announce("DILEMMA FAILED", f"{active.get('title')} — the venue did not hold. {resolution or 'The board marked three names.'}", "crisis", "THE BOARD", add_event=False)
            for row in people:
                self._set_mood(row["id"], "anxious", "The dilemma failed.")
        with self.db.lock:
            self.db.execute("UPDATE events SET active=0, ended_at=? WHERE type='dilemma' AND active=1", (utcnow(),))
            self.db.commit()
        self._meta_set("active_dilemma", None)
        self._audience_react("dilemma", count=2)
        self._bump_version()
        return {"ok": True, "success": success}

    # -- Jury and final two --------------------------------------------
    def _jury_pool(self) -> list[int]:
        return [int(x) for x in (self._meta_get("jury_pool", []) or [])]

    def _jury_eliminate(self, participant_id: int, reason: str = "jury vote") -> dict[str, Any]:
        row = self._participant(participant_id)
        if not row or row["status"] == "eliminated":
            return {"ok": False, "error": "Participant is not in the room."}
        round_number = self._round_number()
        pool = self._jury_pool()
        if participant_id not in pool:
            pool.append(participant_id)
        self._meta_set("jury_pool", pool)
        now = utcnow()
        with self.db.lock:
            self.db.execute(
                "UPDATE participants SET status='eliminated', eliminated_at=?, eliminated_round=?, online='offline', activity='jury' WHERE id=?",
                (now, round_number, participant_id),
            )
            self.db.execute("UPDATE experiment SET voting_open=0, updated_at=? WHERE id=1", (utcnow(),))
            self.db.commit()
        number = len(pool)
        self._add_memory(participant_id, "jury", f"I was eliminated at the jury stage. {reason}", 10)
        self._event("jury_elimination", f"PARTICIPANT {participant_id} IS JURY NUMBER {number}", f"{row['name']} joined the jury.", {"participant_id": participant_id, "jury_number": number, "round": round_number})
        self._announce(
            f"PARTICIPANT {participant_id} IS JURY NUMBER {number}",
            f"The lights turn yellow. {row['name']} is out of the room and joins the jury as jury number {number}. Starfallen is over.",
            "jury", "THE BOARD", add_event=False,
        )
        self._audience_react("jury", target=row, count=2)
        remaining = self._in_room_participants()
        if len(remaining) <= FINAL_TWO:
            finalists = [{"id": r["id"], "name": r["name"]} for r in remaining]
            self._meta_set("final_two", {"finalists": finalists, "created_at": utcnow()})
            with self.db.lock:
                self.db.execute("UPDATE experiment SET phase='finale', updated_at=? WHERE id=1", (utcnow(),))
                self.db.commit()
            self._event("finale", "THE FINAL TWO", "Two names remain. The jury will decide.", {"finalists": finalists})
            self._announce("THE FINAL TWO", f"{finalists[0]['name']} and {finalists[1]['name']} are the last two. The jury will cast one skull each.", "jury", "THE BOARD", add_event=False)
        self._bump_version()
        return {"ok": True, "jury_number": number, "remaining": len(remaining)}

    def run_finale(self) -> dict[str, Any]:
        exp = self.db.one("SELECT * FROM experiment WHERE id=1")
        if not exp:
            return {"ok": False, "error": "No experiment."}
        finalists = self._in_room_participants()
        if len(finalists) > FINAL_TWO:
            return {"ok": False, "error": f"Run the jury rounds until only two remain ({len(finalists)} left)."}
        if len(finalists) < FINAL_TWO:
            return {"ok": False, "error": "The final two are not both in the room."}
        pool = self._jury_pool()
        if not pool:
            pool = [r["id"] for r in self.db.query("SELECT id FROM participants WHERE status='eliminated' ORDER BY eliminated_at DESC LIMIT 7")]
        round_number = int(exp["round_number"])
        sequence = []
        counts: Counter[int] = Counter()
        for juror_id in pool:
            juror = self._participant(juror_id)
            if not juror:
                continue
            target = self._vote_target(juror, finalists)
            if not target:
                target = random.choice(finalists)
            counts[target["id"]] += 1
            sequence.append({"juror_id": juror_id, "juror_name": juror["name"], "target_id": target["id"], "target_name": target["name"]})
            with self.db.lock:
                self.db.execute(
                    "INSERT INTO votes (round_number, voter_id, target_id, kind, weight, created_at) VALUES (?,?,?,'jury',1,?)",
                    (round_number, juror_id, target["id"], utcnow()),
                )
            self._db_commit_safe()
        ranking = counts.most_common()
        if not ranking:
            loser = random.choice(finalists)
        elif ranking[0][1] == ranking[-1][1]:
            loser = random.choice(finalists)
        else:
            loser_id = ranking[0][0]
            loser = next((f for f in finalists if f["id"] == loser_id), finalists[0])
        winner = next(f for f in finalists if f["id"] != loser["id"])
        now = utcnow()
        with self.db.lock:
            self.db.execute("UPDATE participants SET status='eliminated', eliminated_at=?, eliminated_round=?, online='offline', activity='dismissed by the jury' WHERE id=?", (now, round_number, loser["id"]))
            self.db.execute("UPDATE participants SET status='winner', online='online', activity='the last name standing' WHERE id=?", (winner["id"],))
            self.db.execute("UPDATE rounds SET status='resolved', dismissed_id=?, completed_at=? WHERE number=?", (loser["id"], now, round_number))
            self.db.execute("UPDATE experiment SET status='ended', phase='ended', voting_open=0, updated_at=? WHERE id=1", (utcnow(),))
            self.db.commit()
        finale = {
            "sequence": sequence,
            "counts": [{"id": pid, "name": self._name(pid), "skulls": n} for pid, n in ranking],
            "finalists": [{"id": f["id"], "name": f["name"]} for f in finalists],
            "loser_id": loser["id"], "loser_name": loser["name"],
            "winner_id": winner["id"], "winner_name": winner["name"],
            "resolved_at": now,
        }
        self._meta_set("finale", finale)
        self._add_memory(loser["id"], "finale", "The jury chose me. I am dismissed.", 10)
        self._add_memory(winner["id"], "finale", "The jury left me standing. I won The Experiment.", 10)
        self._event("finale", "THE LAST NAME STANDING", f"{winner['name']} wins. {loser['name']} was dismissed by the jury.", {"winner_id": winner["id"], "loser_id": loser["id"]})
        self._announce("THE EXPERIMENT ENDS", f"The jury has spoken. {loser['name']} is dismissed. {winner['name']} is the last name standing.", "jury", "THE BOARD", add_event=False)
        self._audience_react("finale", target=winner, count=3)
        self._bump_version()
        return {"ok": True, "finale": finale}

    def _db_commit_safe(self) -> None:
        try:
            with self.db.lock:
                self.db.commit()
        except Exception:
            pass

    # -- Missions and camera -------------------------------------------
    def _seed_missions(self, force: bool = False) -> None:
        row = self.db.one("SELECT COUNT(*) AS n FROM missions")
        if row and row["n"] and not force:
            return
        if force:
            with self.db.lock:
                self.db.execute("DELETE FROM missions")
                self.db.commit()
        now = utcnow()
        for mission in MISSIONS:
            with self.db.lock:
                self.db.execute(
                    "INSERT INTO missions (title, description, kind, status, reward, created_at) VALUES (?,?,?, 'active', ?, ?)",
                    (mission["title"], mission["description"], mission["kind"], mission["reward"], now),
                )
                self.db.commit()

    def _record_camera(self, kind: str, content: str, meta: dict[str, Any] | None = None) -> int:
        with self.db.lock:
            cur = self.db.execute(
                "INSERT INTO camera_log (kind, content, meta, created_at) VALUES (?,?,?,?)",
                (kind, content[:400], json_dump(meta or {}), utcnow()),
            )
            self.db.commit()
        return cur.lastrowid

    def _maybe_spawn_key(self, exp: Any) -> None:
        """Keys surface at random intervals while Starfallen is running."""
        if exp["status"] != "active" or exp["paused"]:
            return
        active = self._active_participants()
        if len(active) <= JURY_SIZE:
            return
        row = self.db.one(
            "SELECT COUNT(*) AS n FROM safety_keys WHERE round_number=? AND status IN ('on_board','held')",
            (int(exp["round_number"]),),
        )
        if row and row["n"] >= 3:
            return
        if random.random() < 0.09:
            self.spawn_key()

    def _tick_venue(self) -> None:
        venue = self._meta_get("venue_active")
        if not venue:
            return
        try:
            at = datetime.fromisoformat(venue.get("at"))
            if at.tzinfo is None:
                at = at.replace(tzinfo=timezone.utc)
        except (ValueError, TypeError):
            self._meta_set("venue_active", None)
            return
        ttl = 150 if int(venue.get("severity", 2)) >= 3 else 90
        if (datetime.now(timezone.utc) - at).total_seconds() > ttl:
            self._meta_set("venue_active", None)

    # -- The audience ---------------------------------------------------
    def _seed_audience(self, force: bool = False) -> None:
        row = self.db.one("SELECT COUNT(*) AS n FROM audience_members")
        if row and row["n"] and not force:
            return
        if force:
            with self.db.lock:
                self.db.execute("DELETE FROM audience_members")
                self.db.commit()
        picked = random.sample(AUDIENCE_HANDLES, 12)
        now = utcnow()
        with self.db.lock:
            for handle, label, color in picked:
                self.db.execute(
                    "INSERT OR IGNORE INTO audience_members (handle,label,color,joined_at) VALUES (?,?,?,?)",
                    (handle, label, color, now),
                )
            self.db.commit()
        existing = self.db.one("SELECT COUNT(*) AS n FROM audience_messages")
        if not existing or not existing["n"]:
            self._audience_say("greeting", count=4)

    def _dismissed_audience_rows(self) -> list[Any]:
        """Dismissed contestants, excluding anyone seated on the jury."""
        pool = set(self._jury_pool())
        return [
            row for row in self.db.query("SELECT * FROM participants WHERE status='eliminated' ORDER BY eliminated_at DESC, id")
            if row["id"] not in pool
        ]

    def _audience_identity(self, row: Any) -> dict[str, Any]:
        return {
            "kind": "dismissed",
            "id": row["id"],
            "name": row["name"],
            "handle": row["username"],
            "label": row["title"],
            "color": row["color"],
            "sprites": json_load(row["sprites"], []),
            "round": row["eliminated_round"],
        }

    def _insert_audience_message(self, sender_kind: str, sender_id: int | None, handle: str, name: str, color: str, content: str) -> int:
        with self.db.lock:
            cur = self.db.execute(
                "INSERT INTO audience_messages (sender_kind,sender_id,sender_handle,sender_name,sender_color,content,created_at) VALUES (?,?,?,?,?,?,?)",
                (sender_kind, sender_id, handle[:40], name[:40], color, content.strip()[:600], utcnow()),
            )
            self.db.commit()
        return cur.lastrowid

    def _audience_say(self, kind: str = "observation", target: Any = None, count: int = 1, include_dismissed: bool = True) -> int:
        now = utcnow()
        members = self.db.query("SELECT * FROM audience_members ORDER BY id")
        if not members:
            return 0
        dismissed = self._dismissed_audience_rows()
        recent = {row["content"] for row in self.db.query("SELECT content FROM audience_messages ORDER BY id DESC LIMIT 24")}
        posted = 0
        for _ in range(max(1, count)):
            speaker = None
            if include_dismissed and dismissed and random.random() < 0.42:
                row = random.choice(dismissed)
                if kind == "dismissal" and random.random() < 0.55:
                    content = random.choice(DISMISSED_AUDIENCE_LINES)
                else:
                    persona = self._persona_row(row)
                    content = self.text.initiate(persona, "public", "the audience", "", self._current_event_title(), row["mood"])
                if content in recent:
                    continue
                self._insert_audience_message("dismissed", row["id"], row["username"], row["name"], row["color"], content)
                posted += 1
                recent.add(content)
                continue
            speaker = random.choice(members)
            pool = AUDIENCE_LINES.get(kind) or AUDIENCE_LINES["observation"]
            content = random.choice(pool)
            if target is not None:
                name = target["name"] if hasattr(target, "keys") and "name" in target.keys() else str(target)
                if kind == "dismissal" and random.random() < 0.55:
                    content = random.choice([
                        f"{name} is gone. that's the whole round.",
                        f"i keep thinking about {name}.",
                        f"the board really did put {name} up there.",
                        f"somebody just exhaled in that room. i heard it.",
                    ])
                elif kind == "jury" and random.random() < 0.6:
                    content = random.choice([
                        f"{name} gets a vote at the end. that's huge.",
                        f"{name} is seated on the jury now.",
                        f"{name} is out of the room but still deciding who wins.",
                    ])
                elif kind == "safe" and random.random() < 0.55:
                    content = random.choice([
                        f"{name} is safe. the key did that.",
                        f"the board said {name} and the room went silent.",
                        f"{name} just survived the round without a single vote changing.",
                    ])
            if random.random() < 0.22:
                content = f"{content} {random.choice(AUDIENCE_ENDINGS)}"
            if content in recent:
                continue
            self._insert_audience_message("spectator", None, speaker["handle"], speaker["label"], speaker["color"], content)
            posted += 1
            recent.add(content)
        if posted:
            self._bump_version()
        return posted

    def _audience_react(self, kind: str, target: Any = None, count: int = 2) -> None:
        try:
            self._audience_say(kind, target=target, count=count)
        except Exception as error:  # noqa: BLE001
            self._log_ai(None, "system", "AUDIENCE ERROR", str(error))

    def _audience_tick(self) -> None:
        exp = self.db.one("SELECT status, paused FROM experiment WHERE id=1")
        if not exp or exp["paused"]:
            return
        seeded = self.db.one("SELECT COUNT(*) AS n FROM audience_members")
        if not seeded or not seeded["n"]:
            self._seed_audience()
        if random.random() > 0.34:
            return
        kinds = ["observation", "observation", "board", "board", "greeting"]
        self._audience_say(random.choice(kinds), count=2 if random.random() < 0.25 else 1)

    def host_audience_message(self, body: str) -> dict[str, Any]:
        body = str(body or "").strip()[:600]
        if not body:
            return {"ok": False, "error": "Message required."}
        self._insert_audience_message("host", None, "host", "THE HOST", "#d7d9df", body)
        self._bump_version()
        return {"ok": True}

    def summary(self) -> dict[str, Any]:
        """Cheap room summary for lobby and room-list cards."""
        exp = self.db.one("SELECT round_number, phase, status, voting_open, paused FROM experiment WHERE id=1")
        active = self.db.one("SELECT COUNT(*) AS n FROM participants WHERE status='active'")
        jury = self.db.one("SELECT COUNT(*) AS n FROM participants WHERE status='jury'")
        eliminated = self.db.one("SELECT COUNT(*) AS n FROM participants WHERE status='eliminated'")
        return {
            "round": exp["round_number"] if exp else 1,
            "phase": exp["phase"] if exp else "social",
            "status": exp["status"] if exp else "active",
            "voting_open": bool(exp["voting_open"]) if exp else False,
            "paused": bool(exp["paused"]) if exp else False,
            "active": active["n"] if active else 0,
            "jury": jury["n"] if jury else 0,
            "eliminated": eliminated["n"] if eliminated else 0,
        }

    def shutdown(self) -> None:
        self.running = False

    def _insert_message(self, conversation_id: int, sender_id: int | None, content: str, created_at: str | None = None, kind: str = "chat", meta: dict | None = None) -> int:
        now = created_at or utcnow()
        with self.db.lock:
            cur = self.db.execute(
                "INSERT INTO messages (conversation_id, sender_id, content, kind, meta, created_at) VALUES (?,?,?,?,?,?)",
                (conversation_id, sender_id, content.strip(), kind, json_dump(meta or {}), now),
            )
            self.db.execute("UPDATE conversations SET last_message_at=? WHERE id=?", (now, conversation_id))
            self.db.commit()
        self._bump_version()
        return cur.lastrowid

    def _insert_post(self, participant_id: int, content: str, now: str | None = None, likes: list[int] | None = None, tags: list[str] | None = None) -> int:
        with self.db.lock:
            cur = self.db.execute(
                "INSERT INTO posts (participant_id, content, likes, comments, tags, created_at) VALUES (?,?,?,?,?,?)",
                (participant_id, content.strip(), json_dump(likes or []), "[]", json_dump(tags or []), now or utcnow()),
            )
            self.db.commit()
        self._bump_version()
        return cur.lastrowid

    def _insert_post_comment(self, post_id: int, participant_id: int, content: str, now: str | None = None) -> None:
        post = self.db.one("SELECT comments FROM posts WHERE id=?", (post_id,))
        if not post:
            return
        comments = json_load(post["comments"], [])
        comments.append({"participant_id": participant_id, "content": content, "created_at": now or utcnow()})
        with self.db.lock:
            self.db.execute("UPDATE posts SET comments=? WHERE id=?", (json_dump(comments[-12:]), post_id))
            self.db.commit()
        self._bump_version()

    def _like_post(self, post_id: int, participant_id: int) -> None:
        post = self.db.one("SELECT likes FROM posts WHERE id=?", (post_id,))
        if not post:
            return
        likes = json_load(post["likes"], [])
        if participant_id not in likes:
            likes.append(participant_id)
            with self.db.lock:
                self.db.execute("UPDATE posts SET likes=? WHERE id=?", (json_dump(likes[-50:]), post_id))
                self.db.commit()
            self._bump_version()

    def _add_memory(self, participant_id: int, kind: str, content: str, importance: int = 2, related_id: int | None = None) -> None:
        if not participant_id:
            return
        with self.db.lock:
            self.db.execute(
                "INSERT INTO memories (participant_id, kind, content, importance, related_id, created_at) VALUES (?,?,?,?,?,?)",
                (participant_id, kind, content.strip()[:700], importance, related_id, utcnow()),
            )
            count = self.db.one("SELECT COUNT(*) AS n FROM memories WHERE participant_id=?", (participant_id,))
            if count and count["n"] > 260:
                self.db.execute(
                    "DELETE FROM memories WHERE id IN (SELECT id FROM memories WHERE participant_id=? ORDER BY importance ASC, id ASC LIMIT 30)",
                    (participant_id,),
                )
            self.db.commit()

    def _insert_thought(self, participant_id: int, content: str, now: str | None = None) -> None:
        with self.db.lock:
            self.db.execute(
                "INSERT INTO thoughts (participant_id, content, mood, created_at) VALUES (?,?,?,?)",
                (participant_id, content.strip(), self._participant(participant_id)["mood"] if self._participant(participant_id) else "guarded", now or utcnow()),
            )
            self.db.execute("UPDATE participants SET private_thought=? WHERE id=?", (content.strip(), participant_id))
            self.db.commit()
        self._bump_version()

    def _log_ai(self, participant_id: int | None, action: str, mode: str, content: str, detail: str = "") -> None:
        with self.db.lock:
            self.db.execute(
                "INSERT INTO ai_log (participant_id, action, mode, content, detail, created_at) VALUES (?,?,?,?,?,?)",
                (participant_id, action, mode, content[:1000], detail[:1000], utcnow()),
            )
            self.db.commit()

    def _announce(self, title: str, body: str, kind: str = "host", author: str = "THE HOST", add_event: bool = False) -> None:
        now = utcnow()
        with self.db.lock:
            self.db.execute(
                "INSERT INTO announcements (title, body, kind, author, created_at) VALUES (?,?,?,?,?)",
                (title, body, kind, author, now),
            )
            if add_event:
                self.db.execute(
                    "INSERT INTO events (type, title, description, active, round_number, created_at) VALUES (?,?,?,1,?,?)",
                    ("announcement", title, body, self._round_number(), now),
                )
            self.db.execute("UPDATE experiment SET updated_at=?, last_event_at=? WHERE id=1", (now, now))
            self.db.commit()
        self._bump_version()

    def _event(self, kind: str, title: str, description: str, meta: dict | None = None) -> int:
        with self.db.lock:
            cur = self.db.execute(
                "INSERT INTO events (type, title, description, active, round_number, meta, created_at) VALUES (?,?,?,?,?,?,?)",
                (kind, title, description, 1, self._round_number(), json_dump(meta or {}), utcnow()),
            )
            self.db.execute("UPDATE experiment SET last_event_at=? WHERE id=1", (utcnow(),))
            self.db.commit()
        self._bump_version()
        return cur.lastrowid

    # ------------------------------------------------------------------
    # Relationships
    # ------------------------------------------------------------------
    def _pair(self, a: int, b: int) -> tuple[int, int]:
        return (a, b) if a < b else (b, a)

    def _rel(self, a: int, b: int):
        if a == b:
            return None
        x, y = self._pair(a, b)
        return self.db.one("SELECT * FROM relationships WHERE a=? AND b=?", (x, y))

    def _type_for(self, score: int, trust: int) -> str:
        if score >= 78 and trust >= 72:
            return "romantic"
        if score >= 70 and trust >= 55:
            return "alliance"
        if score >= 34:
            return "friendship"
        if score <= -58:
            return "rivalry"
        if score <= -24:
            return "distrust"
        return "neutral"

    def _evolve_relationship(self, a: int, b: int, delta: int, trust_delta: int = 0, note: str = "", importance: int = 1) -> None:
        if not a or not b or a == b:
            return
        x, y = self._pair(a, b)
        row = self.db.one("SELECT * FROM relationships WHERE a=? AND b=?", (x, y))
        if not row:
            return
        score = max(-100, min(100, row["score"] + delta))
        trust = max(-100, min(100, row["trust"] + trust_delta))
        new_type = self._type_for(score, trust)
        old_type = row["type"]
        notes = row["notes"]
        if note:
            notes = (notes + " | " + note)[-500:]
        with self.db.lock:
            self.db.execute(
                "UPDATE relationships SET score=?, trust=?, type=?, notes=?, updated_at=? WHERE a=? AND b=?",
                (score, trust, new_type, notes, utcnow(), x, y),
            )
            self.db.commit()
        if new_type != old_type:
            a_name, b_name = self._name(a), self._name(b)
            if new_type in ("friendship", "alliance"):
                self._add_memory(a, "relationship", f"My connection with {b_name} became {new_type}.", 5, b)
                self._add_memory(b, "relationship", f"My connection with {a_name} became {new_type}.", 5, a)
            elif new_type in ("rivalry", "distrust"):
                self._add_memory(a, "relationship", f"My connection with {b_name} became {new_type}.", 5, b)
                self._add_memory(b, "relationship", f"My connection with {a_name} became {new_type}.", 5, a)
            self._event("relationship", f"{old_type.upper()} → {new_type.upper()}", f"{a_name} and {b_name} shifted to {new_type}.", {"a": a, "b": b})
        self._bump_version()

    def _rel_delta_for_message(self, sender: int, conversation: dict[str, Any], content: str, target_id: int | None = None) -> None:
        low = content.lower()
        positive = any(word in low for word in ["thank", "trust", "glad", "sorry", "help", "together", "ally", "friend", "kind", "listen", "believe"])
        negative = any(word in low for word in ["liar", "hate", "betray", "wrong", "idiot", "suspicious", "coward", "shut up", "fake", "don't trust"])
        ids = json_load(conversation.get("participant_ids"), [])
        if conversation["type"] == "public":
            targets = [pid for pid in ids if pid != sender] if ids else []
        else:
            targets = [pid for pid in ids if pid != sender]
        if target_id:
            targets = [target_id]
        if not targets:
            return
        target = targets[0] if len(targets) == 1 else random.choice(targets)
        delta = 0
        trust = 0
        if positive:
            delta += 4
            trust += 3
        if negative:
            delta -= 6
            trust -= 4
        if conversation["type"] == "dm" and target:
            delta += 2
            trust += 1
        if delta:
            self._evolve_relationship(sender, target, delta, trust, "conversation", 2)
        # Every message slightly increases familiarity with the room.
        if conversation["type"] == "public" and random.random() < 0.18 and len(targets) > 1:
            other = random.choice(targets)
            self._evolve_relationship(sender, other, 1, 0, "", 1)

    def _maybe_alliance(self, a: int, b: int) -> bool:
        rel = self._rel(a, b)
        if not rel:
            return False
        if rel["type"] in ("alliance", "romantic"):
            return False
        if rel["score"] >= 63 and rel["trust"] >= 44 and random.random() < 0.23:
            self._evolve_relationship(a, b, 22, 18, "alliance formed", 6)
            self._add_memory(a, "alliance", f"{self._name(b)} and I agreed to protect each other. For now.", 8, b)
            self._add_memory(b, "alliance", f"{self._name(a)} and I agreed to protect each other. For now.", 8, a)
            self._announce("A QUIET UNDERSTANDING", f"{self._name(a)} and {self._name(b)} have formed an alliance. Neither has confirmed it publicly.", "system", "THE BOARD", add_event=True)
            return True
        return False

    def _update_reputation(self, participant_id: int, delta: int) -> None:
        with self.db.lock:
            self.db.execute("UPDATE participants SET reputation=MAX(0,MIN(100,reputation+?)) WHERE id=?", (delta, participant_id))
            self.db.commit()
        self._bump_version()

    def _set_mood(self, participant_id: int, mood: str | None = None, reason: str = "") -> None:
        if mood is None:
            row = self._participant(participant_id)
            if not row:
                return
            score = 0
            score += (row["reputation"] - 50) / 20
            score += row["sociability"] * 2
            score -= row["chaos"]
            if random.random() < 0.4:
                mood = random.choice(MOODS)
            else:
                mood = "steady" if score >= 1 else "guarded" if score >= 0 else "anxious"
        with self.db.lock:
            self.db.execute("UPDATE participants SET mood=? WHERE id=?", (mood, participant_id))
            self.db.commit()
        if reason:
            self._add_memory(participant_id, "mood", reason, 2)
        self._bump_version()

    # ------------------------------------------------------------------
    # Content generation
    # ------------------------------------------------------------------
    def _generate(
        self,
        persona: dict[str, Any],
        channel: str,
        target: str = "",
        other: str = "",
        event: str = "",
        mood: str = "steady",
        last_message: str = "",
        dm: bool = False,
    ) -> str:
        if last_message and channel in ("public", "dm", "group"):
            simulated = self.text.reply(persona, last_message, target, other, event, mood, dm=dm)
        else:
            simulated = self.text.initiate(persona, channel, target, other, event, mood)
        row = self._participant(int(persona["id"]))
        if not row:
            return simulated
        histories = self.db.query(
            "SELECT content FROM memories WHERE participant_id=? ORDER BY importance DESC, id DESC LIMIT 8",
            (persona["id"],),
        )
        rels = self.db.query(
            "SELECT r.score, r.type, p.name FROM relationships r JOIN participants p ON p.id = CASE WHEN r.a=? THEN r.b ELSE r.a END WHERE r.a=? OR r.b=? ORDER BY ABS(r.score) DESC LIMIT 8",
            (persona["id"], persona["id"], persona["id"]),
        )
        event_title = event or self._current_event_title()
        ai_text = self.ai.generate(
            persona, channel, target, [m["content"] for m in self._recent_messages(self._public_conversation(), 8)],
            [h["content"] for h in histories],
            event_title, mood, [f"{r['name']}: {r['type']} ({r['score']})" for r in rels],
        )
        if ai_text:
            self._log_ai(int(persona["id"]), channel, "AI", ai_text)
            return ai_text
        self._log_ai(int(persona["id"]), channel, "SIM", simulated, f"mood={mood}; event={event_title}")
        return simulated

    def _current_event_title(self) -> str:
        row = self.db.one("SELECT title FROM events WHERE active=1 ORDER BY id DESC LIMIT 1")
        return row["title"] if row else ""

    # ------------------------------------------------------------------
    # Online presence and simulation actions
    # ------------------------------------------------------------------
    def _set_online_states(self, initial: bool = False) -> None:
        participants = self.db.query("SELECT id, activity_rate, status, online FROM participants WHERE status IN ('active','jury')")
        now = datetime.now(timezone.utc)
        for row in participants:
            rate = row["activity_rate"] if not initial else random.uniform(0.2, 1.0)
            roll = random.random()
            if roll < rate * 0.72:
                online = "online"
            elif roll < rate * 0.9:
                online = "away"
            else:
                online = "offline"
            with self.db.lock:
                self.db.execute("UPDATE participants SET online=?, activity=CASE WHEN ?='offline' THEN 'away from the room' WHEN activity='' THEN 'watching the room' ELSE activity END WHERE id=?", (online, online, row["id"]))
                self.db.commit()
        if not initial:
            self._bump_version()

    def _choose_bot(self, exclude: set[int] | None = None) -> Any:
        rows = self.db.query("SELECT * FROM participants WHERE status IN ('active','jury')")
        exclude = exclude or set()
        rows = [row for row in rows if row["id"] not in exclude]
        if not rows:
            return None
        weights = []
        for row in rows:
            base = 0.12 + (row["activity_rate"] or 0.5)
            if row["online"] == "online":
                base += 0.4
            if row["mood"] in ("anxious", "irritated", "hopeful", "determined"):
                base += 0.15
            weights.append(base)
        return random.choices(rows, weights=weights, k=1)[0]

    def _choose_dm_target(self, sender: Any) -> Any:
        rows = self.db.query(
            "SELECT p.*, r.score, r.trust, r.type FROM participants p JOIN relationships r ON p.id = CASE WHEN r.a=? THEN r.b ELSE r.a END WHERE (r.a=? OR r.b=?) AND p.status IN ('active','jury') AND p.id != ?",
            (sender["id"], sender["id"], sender["id"], sender["id"]),
        )
        if not rows:
            return None
        weights = []
        for row in rows:
            w = 1 + max(0, row["score"]) * 0.06 + max(0, row["trust"]) * 0.04
            if row["type"] in ("friendship", "alliance", "romantic"):
                w += 4
            if row["type"] in ("rivalry", "distrust"):
                w += 0.6
            weights.append(w)
        return random.choices(rows, weights=weights, k=1)[0]

    def _choose_other(self, participant_id: int) -> Any:
        rows = self.db.query(
            "SELECT p.* FROM participants p WHERE p.id != ? AND p.status IN ('active','jury') ORDER BY RANDOM() LIMIT 1",
            (participant_id,),
        )
        return rows[0] if rows else None

    def _choose_conversation_for_reply(self, participant_id: int) -> Any:
        rows = [
            conv for conv in self.db.query("SELECT * FROM conversations ORDER BY last_message_at DESC")
            if conv["type"] == "public" or participant_id in json_load(conv["participant_ids"], [])
        ][:12]
        if not rows:
            return self.db.one("SELECT * FROM conversations WHERE type='public' LIMIT 1")
        # Public is always the loudest room; DMs are more likely for closer people.
        weights = []
        for conv in rows:
            weights.append(4 if conv["type"] == "public" else 2.2 if conv["type"] == "group" else 1.4)
        return random.choices(rows, weights=weights, k=1)[0]

    def _perform_action(self, bot: Any) -> bool:
        persona = self._persona_row(bot)
        mood = bot["mood"]
        event = self._current_event_title()
        roll = random.random()
        # A different social repertoire for each contestant.
        strategy = bot["strategy"]
        if strategy in ("observer", "lone wolf") and roll < 0.38:
            roll = 0.58  # more likely to lurk or send a private note
        if strategy in ("socialite", "leader") and roll < 0.2:
            roll = 0.12  # more likely to post publicly
        if roll < 0.2:
            return self._action_thought(bot, persona)
        if roll < 0.48:
            return self._action_public(bot, persona, event)
        if roll < 0.66:
            return self._action_dm(bot, persona, event)
        if roll < 0.78:
            return self._action_post(bot, persona, event)
        if roll < 0.9:
            return self._action_gossip(bot, persona, event)
        if roll < 0.96:
            return self._action_group(bot, persona, event)
        return self._action_like(bot, persona)

    def _action_public(self, bot: Any, persona: dict[str, Any], event: str) -> bool:
        conv = self._public_conversation()
        recent = self._recent_messages(conv, 1)
        last = recent[0] if recent else None
        if last and random.random() < 0.7:
            target_row = self._participant(last["sender_id"]) if last["sender_id"] else None
            target = target_row["name"] if target_row else "the room"
            content = self._generate(persona, "public", target, "", event, bot["mood"], last["content"])
            kind = "message"
        else:
            target_row = self._choose_other(bot["id"])
            target = target_row["name"] if target_row else "the room"
            content = self._generate(persona, "public", target, "", event, bot["mood"])
            kind = "message"
        self._insert_message(conv, bot["id"], content)
        self._add_memory(bot["id"], "conversation", f"I said something in the atrium: {content[:140]}", 1)
        if last and last["sender_id"]:
            self._rel_delta_for_message(bot["id"], self.db.one("SELECT * FROM conversations WHERE id=?", (conv,)), content, last["sender_id"])
        with self.db.lock:
            self.db.execute("UPDATE participants SET activity='chatting in the atrium', last_action_at=? WHERE id=?", (utcnow(), bot["id"]))
            self.db.commit()
        self._bump_version()
        return True

    def _action_dm(self, bot: Any, persona: dict[str, Any], event: str) -> bool:
        target = self._choose_dm_target(bot)
        if not target:
            return self._action_public(bot, persona, event)
        existing = self._find_dm(bot["id"], target["id"])
        if existing:
            conv_id = existing["id"]
        else:
            conv_id = self._create_conversation("dm", f"{bot['name']} & {target['name']}", [bot["id"], target["id"]], bot["id"])
        recent = self._recent_messages(conv_id, 1)
        last = recent[0] if recent else None
        if last and last["sender_id"] != bot["id"] and random.random() < 0.65:
            content = self._generate(persona, "dm", target["name"], "", event, bot["mood"], last["content"], dm=True)
        else:
            content = self._generate(persona, "dm", target["name"], "", event, bot["mood"], dm=True)
        self._insert_message(conv_id, bot["id"], content)
        self._evolve_relationship(bot["id"], target["id"], 6, 5, "private conversation", 3)
        self._add_memory(bot["id"], "dm", f"I privately messaged {target['name']}: {content[:140]}", 3, target["id"])
        self._add_memory(target["id"], "dm", f"{bot['name']} privately messaged me: {content[:140]}", 3, bot["id"])
        with self.db.lock:
            self.db.execute("UPDATE participants SET activity=? WHERE id=?", (f"in a private thread with {target['name']}", bot["id"]))
            self.db.commit()
        self._maybe_alliance(bot["id"], target["id"])
        self._bump_version()
        return True

    def _action_post(self, bot: Any, persona: dict[str, Any], event: str) -> bool:
        content = self._generate(persona, "post", "", "", event, bot["mood"])
        self._insert_post(bot["id"], content, likes=self._seed_likes(bot["id"], self.db.query("SELECT id FROM participants")))
        self._add_memory(bot["id"], "post", f"I posted: {content[:140]}", 2)
        with self.db.lock:
            self.db.execute("UPDATE participants SET activity='posting to the feed' WHERE id=?", (bot["id"],))
            self.db.commit()
        self._bump_version()
        return True

    def _action_gossip(self, bot: Any, persona: dict[str, Any], event: str) -> bool:
        candidates = self.db.query("SELECT * FROM participants WHERE id != ? AND status='active'", (bot["id"],))
        if not candidates:
            return False
        target = random.choice(candidates)
        other = self._choose_other(bot["id"])
        content = self._generate(persona, "gossip", target["name"], other["name"] if other else "", event, bot["mood"])
        # Gossip usually goes to a private listener, not always the whole room.
        if random.random() < 0.62:
            listener = self._choose_dm_target(bot)
            if listener:
                existing = self._find_dm(bot["id"], listener["id"])
                conv_id = existing["id"] if existing else self._create_conversation("dm", f"{bot['name']} & {listener['name']}", [bot["id"], listener["id"]], bot["id"])
                self._insert_message(conv_id, bot["id"], content)
                self._update_reputation(target["id"], -4)
                self._evolve_relationship(bot["id"], listener["id"], 5, 4, "shared gossip", 2)
                self._add_memory(bot["id"], "gossip", f"I told {listener['name']} something about {target['name']}.", 4, target["id"])
                self._add_memory(listener["id"], "gossip", f"{bot['name']} told me something about {target['name']}.", 4, target["id"])
                self._add_memory(target["id"], "gossip", f"I have a feeling {bot['name']} has been talking about me.", 3, bot["id"])
                self._event("gossip", "GOSSIP IN THE WALLS", f"{bot['name']} shared a suspicion about {target['name']} in private.", {"source": bot["id"], "target": target["id"]})
        else:
            conv = self._public_conversation()
            self._insert_message(conv, bot["id"], content)
            self._update_reputation(target["id"], -6)
            self._add_memory(target["id"], "gossip", f"{bot['name']} said something about me in the atrium.", 4, bot["id"])
        with self.db.lock:
            self.db.execute("UPDATE participants SET activity='trading whispers' WHERE id=?", (bot["id"],))
            self.db.commit()
        self._bump_version()
        return True

    def _action_group(self, bot: Any, persona: dict[str, Any], event: str) -> bool:
        groups = self.db.query("SELECT * FROM conversations WHERE type='group' ORDER BY last_message_at DESC LIMIT 6")
        if groups and random.random() < 0.6:
            conv = random.choice(groups)
            ids = json_load(conv["participant_ids"], [])
            if bot["id"] not in ids:
                ids.append(bot["id"])
                with self.db.lock:
                    self.db.execute("UPDATE conversations SET participant_ids=? WHERE id=?", (json_dump(ids), conv["id"]))
                    self.db.commit()
            content = self._generate(persona, "group", "the group", "", event, bot["mood"])
            self._insert_message(conv["id"], bot["id"], content)
            self._add_memory(bot["id"], "group", f"I spoke in the group thread {conv['title']}.", 2)
            with self.db.lock:
                self.db.execute("UPDATE participants SET activity=? WHERE id=?", (f"in group thread {conv['title']}", bot["id"]))
                self.db.commit()
            self._bump_version()
            return True
        targets = []
        pool = self.db.query("SELECT * FROM participants WHERE id != ? AND status='active' ORDER BY RANDOM() LIMIT 4", (bot["id"],))
        for row in pool[:random.randint(2, 4)]:
            targets.append(row["id"])
        if len(targets) < 2:
            return False
        title_pool = ["THE QUIET TABLE", "NO WITNESSES", "BAD SIGNAL", "THE BACK ROOM", "LOOSE THREADS", "NOT AN ALLIANCE"]
        title = random.choice(title_pool)
        conv_id = self._create_conversation("group", title, [bot["id"]] + targets, bot["id"])
        content = self.text.initiate(persona, "dm", "everyone", "", event, bot["mood"])
        self._insert_message(conv_id, bot["id"], content)
        self._add_memory(bot["id"], "group", f"I started a group thread called {title}.", 3)
        self._event("group", "A NEW ROOM OPENED", f"{bot['name']} created a private group called {title}.", {"conversation": conv_id})
        self._bump_version()
        return True

    def _action_like(self, bot: Any, persona: dict[str, Any]) -> bool:
        posts = self.db.query("SELECT * FROM posts ORDER BY id DESC LIMIT 8")
        if not posts:
            return False
        post = random.choice(posts)
        self._like_post(post["id"], bot["id"])
        if random.random() < 0.5:
            comment = self.text.comment(persona, post["content"], bot["mood"])
            self._insert_post_comment(post["id"], bot["id"], comment)
        with self.db.lock:
            self.db.execute("UPDATE participants SET activity='reading the feed' WHERE id=?", (bot["id"],))
            self.db.commit()
        self._bump_version()
        return True

    def _action_thought(self, bot: Any, persona: dict[str, Any]) -> bool:
        target = self._choose_other(bot["id"])
        content = self.text.thought(persona, target["name"] if target else "the room", "", self._current_event_title(), bot["mood"])
        self._insert_thought(bot["id"], content)
        self._add_memory(bot["id"], "thought", content, 2, target["id"] if target else None)
        with self.db.lock:
            self.db.execute("UPDATE participants SET activity='thinking quietly' WHERE id=?", (bot["id"],))
            self.db.commit()
        return True

    def _create_conversation(self, kind: str, title: str, participant_ids: list[int], created_by: int | None, now: str | None = None) -> int:
        now = now or utcnow()
        with self.db.lock:
            cur = self.db.execute(
                "INSERT INTO conversations (type,title,participant_ids,created_by,created_at,last_message_at) VALUES (?,?,?,?,?,?)",
                (kind, title, json_dump(participant_ids), created_by, now, now),
            )
            self.db.commit()
        self._bump_version()
        return cur.lastrowid

    def _loop(self) -> None:
        while self.running:
            try:
                self._tick()
            except Exception as error:  # noqa: BLE001
                self._log_ai(None, "system", "ERROR", str(error))
            time.sleep(self.tick_seconds)

    def _tick(self) -> None:
        exp = self.db.one("SELECT * FROM experiment WHERE id=1")
        if not exp or exp["paused"] or exp["status"] in ("ended", "enrollment"):
            return
        try:
            self._bot_drive_keys()
            self._maybe_spawn_key(exp)
            self._tick_venue()
            self._audience_tick()
        except Exception as error:  # noqa: BLE001
            self._log_ai(None, "system", "VENUE/AUDIENCE ERROR", str(error))
        if exp["status"] == "jury":
            # The jury rounds still run, but no social simulation chatter.
            pass
        if random.random() < 0.16:
            self._set_online_states()
            return
        self._set_online_states()
        actions = 1 if random.random() < 0.68 else 2
        if random.random() < 0.12:
            actions = 0
        chosen: set[int] = set()
        for _ in range(actions):
            bot = self._choose_bot(chosen)
            if not bot:
                break
            chosen.add(bot["id"])
            self._perform_action(bot)
            time.sleep(random.uniform(0.15, 0.7))
        # Occasionally update moods without producing a public action.
        if random.random() < 0.4:
            bot = self._choose_bot(chosen)
            if bot:
                self._set_mood(bot["id"], reason="The room changed around me.")

    # ------------------------------------------------------------------
    # Voting and rounds
    # ------------------------------------------------------------------
    def _round_number(self) -> int:
        exp = self.db.one("SELECT round_number FROM experiment WHERE id=1")
        return int(exp["round_number"]) if exp else 1

    def _active_participants(self) -> list[Any]:
        return self.db.query("SELECT * FROM participants WHERE status='active' ORDER BY id")

    def _vote_target(self, voter: Any, candidates: list[Any]) -> Any | None:
        candidates = [c for c in candidates if c["id"] != voter["id"]]
        if not candidates:
            return None
        best = None
        best_score = -10**9
        for candidate in candidates:
            rel = self._rel(voter["id"], candidate["id"])
            score = 0.0
            score += random.uniform(-8, 8)
            if rel:
                score -= rel["score"] * 0.34
                score -= rel["trust"] * 0.18
                if rel["type"] in ("alliance", "friendship"):
                    score -= 28
                if rel["type"] == "romantic":
                    score -= 55
                if rel["type"] in ("rivalry", "distrust"):
                    score += 32
            score += (100 - candidate["reputation"]) * 0.12
            score += candidate["skulls"] * 0.4
            # Strategic players target high-social-capital contestants.
            if voter["strategy"] in ("strategist", "opportunist"):
                score += candidate["sociability"] * 18
            if voter["strategy"] == "chaos":
                score += random.uniform(-35, 45)
            if voter["strategy"] in ("protector", "loyalist", "leader"):
                if rel and rel["score"] > 30:
                    score -= 50
            if voter["strategy"] == "lone wolf":
                if rel and rel["score"] > 0:
                    score -= 20
                score += random.uniform(-12, 18)
            if candidate["reputation"] > 68:
                score += 8
            if candidate["skulls"] >= 3:
                score += 5
            if rel and "private" in (rel["notes"] or ""):
                score += 2
            if score > best_score:
                best_score = score
                best = candidate
        return best

    def start_voting(self) -> dict[str, Any]:
        exp = self.db.one("SELECT * FROM experiment WHERE id=1")
        if not exp:
            return {"ok": False, "error": "No experiment."}
        if exp["status"] not in ("active", "jury"):
            return {"ok": False, "error": "Voting is only available while the experiment is running."}
        if exp["phase"] == "finale":
            return {"ok": False, "error": "The final two are decided by the jury. Run the finale."}
        if exp["phase"] == "tiebreaker" and exp["tiebreaker"]:
            tie = json_load(exp["tiebreaker"], {})
            if not tie.get("resolved"):
                return {"ok": False, "error": "Resolve the tiebreaker before the next vote."}
        if exp["voting_open"]:
            return {"ok": True, "voting_open": True}
        round_number = int(exp["round_number"])
        active = self._active_participants()
        if len(active) <= FINAL_TWO:
            return {"ok": False, "error": "Only two remain. Run the finale."}
        jury_mode = exp["status"] == "jury"
        if not jury_mode and len(active) <= JURY_SIZE:
            self._enter_jury()
            self._bump_version()
            return {"ok": True, "jury": True, "voting_open": False, "round": self._round_number(), "message": "The jury stage has begun. Open the jury vote when the room is ready."}
        existing = self.db.one("SELECT COUNT(*) AS n FROM votes WHERE round_number=? AND kind='skull'", (round_number,))
        if existing and existing["n"]:
            # A reset/replay can leave old votes in place. Do not duplicate.
            pass
        for voter in active:
            if self.db.one("SELECT id FROM votes WHERE round_number=? AND voter_id=? AND kind='skull'", (round_number, voter["id"])):
                continue
            target = self._vote_target(voter, active)
            if not target:
                continue
            with self.db.lock:
                self.db.execute(
                    "INSERT INTO votes (round_number, voter_id, target_id, kind, weight, created_at) VALUES (?,?,?, 'skull', 1, ?)",
                    (round_number, voter["id"], target["id"], utcnow()),
                )
                self.db.execute("UPDATE participants SET skulls = skulls + 1 WHERE id=?", (target["id"],))
                self.db.commit()
            reason = self._vote_reason(voter, target)
            self._add_memory(voter["id"], "vote", f"Round {round_number}: I placed a skull on {target['name']}. {reason}", 5, target["id"])
            self._add_memory(target["id"], "vote", f"Round {round_number}: I received a skull from {voter['name']}.", 4, voter["id"])
        with self.db.lock:
            self.db.execute("UPDATE experiment SET voting_open=1, phase=?, updated_at=? WHERE id=1", ("jury_vote" if jury_mode else "voting", utcnow()))
            self.db.commit()
        if jury_mode:
            self._announce(
                "THE JURY VOTES",
                f"Jury round {round_number}. The lights are yellow. Every remaining contestant places a skull, and the most-skulled name joins the jury.",
                "jury", "THE BOARD", add_event=True,
            )
        else:
            self._announce("THE BOARD IS OPEN", f"Round {round_number} skull voting has begun. Thirty names. One board. The top three become STARFALLEN.", "system", "THE BOARD", add_event=True)
        self._bump_version()
        return {"ok": True, "voting_open": True, "round": round_number, "jury": jury_mode}

    def _vote_reason(self, voter: Any, target: Any) -> str:
        rel = self._rel(voter["id"], target["id"])
        if not rel:
            return "I had nothing better to go on."
        if rel["type"] in ("rivalry", "distrust"):
            return "I don't trust them."
        if rel["type"] in ("alliance", "friendship"):
            return "I'm protecting someone else. I hope they understand."
        if voter["strategy"] == "chaos":
            return "Because the board looked lonely."
        return "They feel dangerous to keep around."

    def close_voting(self) -> dict[str, Any]:
        exp = self.db.one("SELECT * FROM experiment WHERE id=1")
        if not exp:
            return {"ok": False, "error": "No experiment."}
        if not exp["voting_open"]:
            return {"ok": False, "error": "Voting is not open."}
        round_number = int(exp["round_number"])
        votes = self.db.query("SELECT * FROM votes WHERE round_number=? AND kind='skull'", (round_number,))
        if not votes:
            self.start_voting()
            votes = self.db.query("SELECT * FROM votes WHERE round_number=? AND kind='skull'", (round_number,))
        counts: Counter[int] = Counter()
        for vote in votes:
            counts[vote["target_id"]] += vote["weight"]
        active = self._active_participants()
        active_ids = {row["id"] for row in active}
        ranking = [(pid, n) for pid, n in counts.items() if pid in active_ids]
        ranking.sort(key=lambda item: (-item[1], random.random()))
        if not ranking:
            return {"ok": False, "error": "No valid votes were cast."}

        # ---- Jury rounds: the most-skulled name joins the jury. ----
        if exp["status"] == "jury":
            top_id, top_count = ranking[0]
            top_ids = [pid for pid, _ in ranking[:3]]
            with self.db.lock:
                self.db.execute(
                    "UPDATE rounds SET starfallen=?, dismissed_id=?, vote_counts=?, status='resolved', completed_at=? WHERE number=?",
                    (json_dump(top_ids), top_id, json_dump({str(pid): n for pid, n in ranking}), utcnow(), round_number),
                )
                self.db.execute("UPDATE experiment SET voting_open=0, updated_at=? WHERE id=1", (utcnow(),))
                self.db.commit()
            result = self._jury_eliminate(top_id, f"Jury round {round_number} — most skulls ({top_count})")
            remaining = self._active_participants()
            if len(remaining) > FINAL_TWO:
                next_round = round_number + 1
                with self.db.lock:
                    self.db.execute("UPDATE participants SET skulls=0 WHERE status='active'")
                    self.db.execute(
                        "UPDATE experiment SET round_number=?, phase='jury', voting_open=0, tiebreaker=NULL, current_challenge=?, challenge_description=?, updated_at=? WHERE id=1",
                        (next_round, "THE JURY", "The lights stay yellow. The most-skulled name joins the jury.", utcnow()),
                    )
                    self.db.execute("INSERT INTO rounds (number, challenge, status, created_at) VALUES (?,?, 'active', ?)", (next_round, "THE JURY", utcnow()))
                    self.db.commit()
            self._bump_version()
            return {"ok": True, "jury": True, "jury_number": result.get("jury_number"), "dismissed": self._name(top_id), "remaining": len(remaining)}

        top = ranking[:3]
        top_ids = [pid for pid, _ in top]
        # Safety keys are played before the board decides who falls.
        safe_ids = self._resolve_safety_keys(ranking, round_number)
        candidates = [pid for pid, _ in ranking if pid not in safe_ids]
        if not candidates:
            candidates = [pid for pid, _ in ranking]
        dismissed_id = candidates[0]
        top_names = [self._name(pid) for pid in top_ids]
        with self.db.lock:
            self.db.execute(
                "UPDATE rounds SET starfallen=?, dismissed_id=?, vote_counts=?, status='resolved', completed_at=? WHERE number=?",
                (json_dump(top_ids), dismissed_id, json_dump({str(pid): n for pid, n in ranking}), utcnow(), round_number),
            )
            self.db.execute("UPDATE experiment SET voting_open=0, updated_at=? WHERE id=1", (utcnow(),))
            self.db.commit()
        self._dismiss(dismissed_id, f"Round {round_number} — most skulls", round_number)
        if safe_ids:
            safe_row = self._participant(safe_ids[0])
            if safe_row:
                self._audience_react("safe", target=safe_row, count=2)
        remaining_active = self._active_participants()
        if len(remaining_active) <= JURY_SIZE:
            self._enter_jury()
            with self.db.lock:
                self.db.execute("UPDATE experiment SET phase='jury' WHERE id=1")
                self.db.commit()
            self._bump_version()
            return {"ok": True, "starfallen": top_names, "dismissed": self._name(dismissed_id), "safe": [self._name(pid) for pid in safe_ids], "jury": True}
        tiebreaker = None
        if round_number % 2 == 0 and len(top_ids) >= 3:
            tiebreaker = self._create_tiebreaker(top_ids[1], top_ids[2], round_number)
            with self.db.lock:
                self.db.execute("UPDATE experiment SET phase='tiebreaker', tiebreaker=?, updated_at=? WHERE id=1", (json_dump(tiebreaker), utcnow()))
                self.db.commit()
            self._announce(
                "A TIEBREAKER IS CALLED",
                f"{self._name(top_ids[1])} and {self._name(top_ids[2])} are the remaining STARFALLEN. They each nominated one person. The cards will decide.",
                "system", "THE BOARD", add_event=True,
            )
        else:
            with self.db.lock:
                self.db.execute("UPDATE experiment SET phase='results', updated_at=? WHERE id=1", (utcnow(),))
                self.db.commit()
            self._announce("ROUND RESOLVED", f"Round {round_number} is closed. {self._name(dismissed_id)} has been dismissed. The top three were {', '.join(top_names)}.", "system", "THE BOARD", add_event=True)
        self._bump_version()
        return {"ok": True, "starfallen": top_names, "dismissed": self._name(dismissed_id), "safe": [self._name(pid) for pid in safe_ids], "tiebreaker": tiebreaker}

    def _create_tiebreaker(self, nominator_a: int, nominator_b: int, round_number: int) -> dict[str, Any]:
        active = [row for row in self._active_participants() if row["id"] not in (nominator_a, nominator_b)]
        nominees = []
        for nominator in (nominator_a, nominator_b):
            target = self._vote_target(self._participant(nominator), active)
            if target and target["id"] not in [n["id"] for n in nominees]:
                nominees.append({"id": target["id"], "name": target["name"], "nominated_by": self._name(nominator)})
        while len(nominees) < 2 and active:
            target = random.choice(active)
            if target["id"] not in [n["id"] for n in nominees]:
                nominees.append({"id": target["id"], "name": target["name"], "nominated_by": "the board"})
        tiebreaker = {
            "round": round_number,
            "nominators": [{"id": nominator_a, "name": self._name(nominator_a)}, {"id": nominator_b, "name": self._name(nominator_b)}],
            "nominees": nominees,
            "pending": True,
            "resolved": False,
            "sequence": [],
            "red_id": None,
            "dismissed_id": None,
        }
        # Make the pending card visible in the round record immediately, not
        # only after the host resolves it.
        with self.db.lock:
            self.db.execute("UPDATE rounds SET tiebreaker=? WHERE number=?", (json_dump(tiebreaker), round_number))
            self.db.commit()
        return tiebreaker

    def run_tiebreaker(self) -> dict[str, Any]:
        exp = self.db.one("SELECT * FROM experiment WHERE id=1")
        if not exp or not exp["tiebreaker"]:
            return {"ok": False, "error": "No pending tiebreaker."}
        tie = json_load(exp["tiebreaker"], {})
        if tie.get("resolved"):
            return {"ok": True, "tiebreaker": tie}
        nominees = tie.get("nominees", [])
        if len(nominees) < 2:
            return {"ok": False, "error": "The tiebreaker does not have two nominees."}
        # Fair selection, independent of the host. The sequence alternates for the
        # visual card animation and ends on red.
        pair = [nominees[0], nominees[1]]
        loser_index = secrets.randbelow(2)
        red = pair[loser_index]
        black = pair[1 - loser_index]
        flips = []
        side = "red"
        for _ in range(random.randint(7, 13)):
            flips.append({"id": red["id"] if side == "red" else black["id"], "side": side})
            side = "black" if side == "red" else "red"
        if flips[-1]["side"] != "red":
            flips.append({"id": red["id"], "side": "red"})
        tie.update({
            "pending": False, "resolved": True, "sequence": flips,
            "red_id": red["id"], "black_id": black["id"],
            "dismissed_id": red["id"], "dismissed_name": red["name"],
            "resolved_at": utcnow(),
        })
        with self.db.lock:
            self.db.execute("UPDATE rounds SET tiebreaker=? WHERE number=?", (json_dump(tie), int(exp["round_number"])))
            self.db.execute("UPDATE experiment SET tiebreaker=?, phase='results', updated_at=? WHERE id=1", (json_dump(tie), utcnow()))
            self.db.commit()
        self._dismiss(red["id"], f"Round {exp['round_number']} — tiebreaker", int(exp["round_number"]))
        self._announce(
            "THE RED CARD",
            f"The tiebreaker has resolved. {red['name']} was selected by the red card and is dismissed. {black['name']} remains.",
            "system", "THE BOARD", add_event=True,
        )
        if len(self._active_participants()) <= JURY_SIZE:
            self._enter_jury()
        self._bump_version()
        return {"ok": True, "tiebreaker": tie}

    def _dismiss(self, participant_id: int, reason: str, round_number: int) -> None:
        row = self._participant(participant_id)
        if not row or row["status"] == "eliminated":
            return
        now = utcnow()
        with self.db.lock:
            self.db.execute(
                "UPDATE participants SET status='eliminated', eliminated_at=?, eliminated_round=?, online='offline', activity='dismissed' WHERE id=?",
                (now, round_number, participant_id),
            )
            self.db.execute("UPDATE experiment SET last_event_at=? WHERE id=1", (now,))
            self.db.commit()
        self._add_memory(participant_id, "dismissal", f"I was dismissed in round {round_number}. {reason}", 10)
        for other in self.db.query("SELECT id, name FROM participants WHERE id != ? AND status IN ('active','jury')", (participant_id,)):
            self._add_memory(other["id"], "dismissal", f"{row['name']} was dismissed in round {round_number}. {reason}", 8, participant_id)
            rel = self._rel(other["id"], participant_id)
            if rel and rel["type"] in ("friendship", "alliance", "romantic"):
                self._set_mood(other["id"], "lonely", f"{row['name']} is gone.")
            elif rel and rel["type"] in ("rivalry", "distrust"):
                self._set_mood(other["id"], "guarded", f"{row['name']} is gone. I don't feel relieved.")
        self._event("elimination", "DISMISSED", f"{row['name']} was dismissed in round {round_number}. {reason}", {"participant_id": participant_id, "round": round_number})
        self._announce("DISMISSED", f"{row['name']} — {row['title']} — has been dismissed. Round {round_number}.", "system", "THE BOARD", add_event=False)
        self._audience_react("dismissal", target=row, count=random.randint(2, 4))
        self._bump_version()

    def _enter_jury(self) -> None:
        exp = self.db.one("SELECT status, phase, round_number FROM experiment WHERE id=1")
        if not exp or exp["status"] == "jury":
            return
        next_round = int(exp["round_number"]) + 1
        if not self._meta_get("jury_pool"):
            self._meta_set("jury_pool", [])
        with self.db.lock:
            self.db.execute("UPDATE participants SET skulls=0 WHERE status='active'")
            self.db.execute(
                "UPDATE experiment SET status='jury', phase='jury', voting_open=0, round_number=?, tiebreaker=NULL, current_challenge=?, challenge_description=?, updated_at=? WHERE id=1",
                (next_round, "THE JURY", "The lights stay yellow. Each round, the most-skulled name joins the jury.", utcnow()),
            )
            self.db.execute("INSERT INTO rounds (number, challenge, status, created_at) VALUES (?,?, 'active', ?)", (next_round, "THE JURY", utcnow()))
            self.db.commit()
        self._announce(
            "THE LIGHTS TURN YELLOW",
            "Nine remain. Starfallen is over. The jury stage begins. Each round, the most-skulled name joins the jury. This continues until two are left.",
            "jury", "THE BOARD", add_event=True,
        )
        self._event("jury", "THE JURY STAGE", "Nine remain. The lights turn yellow. The most-skulled name joins the jury each round.", {"remaining": 9, "round": next_round})
        self._bump_version()

    def advance_round(self) -> dict[str, Any]:
        exp = self.db.one("SELECT * FROM experiment WHERE id=1")
        if not exp:
            return {"ok": False, "error": "No experiment."}
        if exp["status"] == "jury":
            if exp["phase"] == "finale" or len(self._active_participants()) <= FINAL_TWO:
                return {"ok": False, "error": "The final two are set. Run the finale."}
            return {"ok": True, "jury": True, "round": int(exp["round_number"]), "message": "Start voting for the next jury round."}
        if exp["voting_open"]:
            return {"ok": False, "error": "Close voting before advancing the round."}
        if exp["phase"] == "tiebreaker" and exp["tiebreaker"]:
            tie = json_load(exp["tiebreaker"], {})
            if not tie.get("resolved"):
                return {"ok": False, "error": "Resolve the tiebreaker before advancing."}
        if len(self._active_participants()) <= JURY_SIZE:
            self._enter_jury()
            return {"ok": True, "jury": True}
        next_round = int(exp["round_number"]) + 1
        challenge = random.choice(CHALLENGES)
        with self.db.lock:
            self.db.execute("UPDATE participants SET skulls=0 WHERE status='active'")
            self.db.execute(
                "UPDATE experiment SET round_number=?, phase='social', voting_open=0, tiebreaker=NULL, current_challenge=?, challenge_description=?, updated_at=? WHERE id=1",
                (next_round, challenge[0], challenge[1], utcnow()),
            )
            self.db.execute("INSERT INTO rounds (number, challenge, status, created_at) VALUES (?,?, 'active', ?)", (next_round, challenge[0], utcnow()))
            self.db.commit()
        self._announce("ROUND " + str(next_round).zfill(2), f"The board has reset. New challenge: {challenge[0]}. {challenge[1]}", "system", "THE BOARD", add_event=True)
        self._event("challenge", challenge[0], challenge[1], {"round": next_round})
        self._set_online_states()
        self._bump_version()
        return {"ok": True, "round": next_round, "challenge": challenge[0]}

    # ------------------------------------------------------------------
    # Host actions
    # ------------------------------------------------------------------
    def login(self, code: str, ip: str = "") -> dict[str, Any]:
        if not secrets.compare_digest(code.upper().strip(), self.host_code):
            return {"ok": False, "error": "Host code rejected."}
        token = secrets.token_urlsafe(32)
        self.tokens[token] = time.time() + 60 * 60 * 24 * 7
        return {"ok": True, "token": token, "expires_in": 60 * 60 * 24 * 7}

    def verify(self, token: str | None) -> bool:
        if not token:
            return False
        expiry = self.tokens.get(token)
        if not expiry:
            return False
        if expiry < time.time():
            self.tokens.pop(token, None)
            return False
        return True

    def logout(self, token: str | None) -> None:
        if token:
            self.tokens.pop(token, None)

    def admin_action(self, action: str, payload: dict[str, Any]) -> dict[str, Any]:
        if action == "start":
            exp = self.db.one("SELECT * FROM experiment WHERE id=1")
            if not exp:
                return {"ok": False, "error": "No experiment."}
            with self.db.lock:
                self.db.execute("UPDATE experiment SET status='active', phase='social', paused=0, updated_at=? WHERE id=1", (utcnow(),))
                self.db.commit()
            self._announce("EXPERIMENT 001 BEGINS", "Thirty contestants. FORMAT: STARFALLEN. The first round is live.", "system", "THE HOST", add_event=True)
            self._bump_version()
            return {"ok": True}
        if action == "pause":
            value = 1 if payload.get("paused", True) else 0
            with self.db.lock:
                self.db.execute("UPDATE experiment SET paused=?, updated_at=? WHERE id=1", (value, utcnow()))
                self.db.commit()
            self._bump_version()
            return {"ok": True, "paused": bool(value)}
        if action == "announce":
            title = str(payload.get("title") or "ANNOUNCEMENT").strip()[:100]
            body = str(payload.get("body") or "").strip()[:2000]
            if not body:
                return {"ok": False, "error": "Announcement body is required."}
            self._announce(title, body, "host", "THE HOST", add_event=True)
            conv = self._public_conversation()
            self._insert_message(conv, None, f"[HOST] {title}: {body}", kind="host")
            return {"ok": True}
        if action == "host_message":
            body = str(payload.get("body") or "").strip()[:1000]
            if not body:
                return {"ok": False, "error": "Message required."}
            conv = self._public_conversation()
            self._insert_message(conv, None, body, kind="host")
            self._announce("THE HOST SPEAKS", body, "host", "THE HOST", add_event=False)
            self._bump_version()
            return {"ok": True}
        if action == "audience_post":
            return self.host_audience_message(str(payload.get("body") or ""))
        if action == "challenge":
            title = str(payload.get("title") or "").strip()[:120]
            description = str(payload.get("description") or "").strip()[:1000]
            if not title:
                return {"ok": False, "error": "Challenge title required."}
            with self.db.lock:
                self.db.execute("UPDATE experiment SET current_challenge=?, challenge_description=?, updated_at=? WHERE id=1", (title, description, utcnow()))
                self.db.execute("UPDATE rounds SET challenge=? WHERE number=? AND status='active'", (title, self._round_number()))
                self.db.commit()
            self._event("challenge", title, description, {"round": self._round_number()})
            self._announce("NEW CHALLENGE", f"{title} — {description}", "system", "THE BOARD", add_event=False)
            self._bump_version()
            return {"ok": True}
        if action == "twist":
            kind = str(payload.get("kind") or "").strip()[:80]
            description = str(payload.get("description") or "").strip()[:1000]
            severity = int(payload.get("severity") or 0)
            if not description:
                twist = random.choice(TWISTS)
                kind, description, severity = twist[0], twist[1], twist[2]
            severity = max(1, min(3, severity or 2))
            self._gather_venue(f"TWIST: {kind or 'THE ROOM CHANGES'}", description, severity, kind="twist")
            return {"ok": True, "severity": severity}
        if action == "crisis":
            title = str(payload.get("title") or "").strip()[:100]
            description = str(payload.get("description") or "").strip()[:1000]
            if not title or not description:
                crisis = random.choice(CRISES)
                title, description = crisis[0], crisis[1]
            self._gather_venue(title, description, 3, kind="crisis")
            return {"ok": True}
        if action == "dilemma":
            title = str(payload.get("title") or "").strip()[:100]
            description = str(payload.get("description") or "").strip()[:1000]
            prompt = str(payload.get("prompt") or "").strip()[:200]
            if not title or not description:
                dilemma = random.choice(DILEMMAS)
                title, description, prompt = dilemma[0], dilemma[1], dilemma[2]
            venue = self._gather_venue(title, description, int(payload.get("severity") or 2), kind="dilemma")
            active = self._meta_get("active_dilemma") or {}
            active["prompt"] = prompt or "The venue must decide together."
            active["title"] = title
            active["description"] = description
            self._meta_set("active_dilemma", active)
            return {"ok": True, "dilemma": active}
        if action == "resolve_dilemma":
            success = bool(payload.get("success", True))
            resolution = str(payload.get("resolution") or "").strip()[:400]
            return self._resolve_dilemma(success, resolution)
        if action == "spawn_key":
            return self.spawn_key(str(payload.get("location") or "") or None)
        if action == "give_key":
            return self.give_key(int(payload.get("key_id") or 0), int(payload.get("participant_id") or 0))
        if action == "run_finale":
            return self.run_finale()
        if action == "camera":
            current = self._meta_get("camera", {}) or {}
            enabled = bool(payload.get("enabled", True))
            mode = str(payload.get("mode") or current.get("mode") or "drone")[:40]
            location = str(payload.get("location") or current.get("location") or "THE ATRIUM")[:60].upper()
            camera = {"enabled": enabled, "mode": mode, "location": location, "at": utcnow(), "host": True}
            self._meta_set("camera", camera)
            self._record_camera("camera", f"Camera mode {'engaged' if enabled else 'released'} at {location} ({mode}).", camera)
            self._announce("CAMERA MODE", f"The host camera is {'live' if enabled else 'off'} at {location}. The drone is visible to the room.", "system", "THE HOST", add_event=False)
            self._bump_version()
            return {"ok": True, "camera": camera}
        if action == "drone":
            location = str(payload.get("location") or "THE ATRIUM")[:60].upper()
            drone = {"location": location, "moving": bool(payload.get("moving", True)), "at": utcnow(), "target_id": payload.get("participant_id")}
            self._meta_set("drone", drone)
            self._record_camera("drone", f"Drone moved to {location}{' and is tracking a contestant' if drone['target_id'] else ''}.", drone)
            self._bump_version()
            return {"ok": True, "drone": drone}
        if action == "mission_complete":
            mission_id = int(payload.get("mission_id") or 0)
            mission = self.db.one("SELECT * FROM missions WHERE id=?", (mission_id,))
            if not mission:
                return {"ok": False, "error": "Mission not found."}
            with self.db.lock:
                self.db.execute("UPDATE missions SET status='completed', completed_at=? WHERE id=?", (utcnow(), mission_id))
                self.db.commit()
            self._record_camera("mission", f"Mission complete: {mission['title']}", {"mission_id": mission_id})
            self._announce("MISSION COMPLETE", f"{mission['title']} is in the can.", "system", "THE HOST", add_event=False)
            self._bump_version()
            return {"ok": True}
        if action == "mission_add":
            title = str(payload.get("title") or "").strip()[:120]
            description = str(payload.get("description") or "").strip()[:600]
            if not title:
                return {"ok": False, "error": "Mission title required."}
            kind = str(payload.get("kind") or "b_roll")[:30]
            reward = str(payload.get("reward") or "")[:120]
            with self.db.lock:
                cur = self.db.execute(
                    "INSERT INTO missions (title, description, kind, status, reward, created_at) VALUES (?,?,?, 'active', ?, ?)",
                    (title, description, kind, reward, utcnow()),
                )
                self.db.commit()
            self._record_camera("mission", f"New mission: {title}", {"mission_id": cur.lastrowid})
            self._bump_version()
            return {"ok": True, "mission_id": cur.lastrowid}
        if action == "camera_capture":
            content = str(payload.get("content") or "B-roll captured.").strip()[:300]
            target_id = int(payload.get("participant_id") or 0)
            location = str(payload.get("location") or "THE VENUE FLOOR")[:60].upper()
            entry = self._record_camera("capture", content, {"participant_id": target_id or None, "location": location})
            self._bump_version()
            return {"ok": True, "entry": entry}
        if action == "event":
            title = str(payload.get("title") or "").strip()[:100]
            description = str(payload.get("description") or "").strip()[:800]
            if not title:
                return {"ok": False, "error": "Event title required."}
            self._event("host_event", title, description, {"active": True})
            self._announce(title, description, "system", "THE HOST", add_event=False)
            self._bump_version()
            return {"ok": True}
        if action == "toggle_event":
            event_id = int(payload.get("event_id") or 0)
            active = 1 if payload.get("active", True) else 0
            with self.db.lock:
                self.db.execute("UPDATE events SET active=?, ended_at=? WHERE id=?", (active, None if active else utcnow(), event_id))
                self.db.commit()
            self._bump_version()
            return {"ok": True}
        if action == "start_voting":
            return self.start_voting()
        if action == "close_voting":
            return self.close_voting()
        if action == "run_tiebreaker":
            return self.run_tiebreaker()
        if action == "advance_round":
            return self.advance_round()
        if action == "eliminate":
            pid = int(payload.get("participant_id") or 0)
            row = self._participant(pid)
            if not row or row["status"] == "eliminated":
                return {"ok": False, "error": "Participant is not active."}
            exp = self.db.one("SELECT status FROM experiment WHERE id=1")
            if exp and exp["status"] == "jury":
                result = self._jury_eliminate(pid, "Administrator dismissal")
                remaining = self._active_participants()
                if len(remaining) > FINAL_TWO:
                    with self.db.lock:
                        self.db.execute("UPDATE participants SET skulls=0 WHERE status='active'")
                        self.db.execute("UPDATE experiment SET phase='jury' WHERE id=1")
                        self.db.commit()
                return result
            self._dismiss(pid, "Administrator dismissal", self._round_number())
            if len(self._active_participants()) <= JURY_SIZE:
                self._enter_jury()
            return {"ok": True, "dismissed": row["name"]}
        if action == "set_reputation":
            pid = int(payload.get("participant_id") or 0)
            value = max(0, min(100, int(payload.get("reputation") or 50)))
            with self.db.lock:
                self.db.execute("UPDATE participants SET reputation=? WHERE id=?", (value, pid))
                self.db.commit()
            self._bump_version()
            return {"ok": True}
        if action == "reset":
            if payload.get("confirm") != "RESET":
                return {"ok": False, "error": "Confirmation required."}
            self.reset_experiment(announce=True)
            return {"ok": True}
        if action == "simulate":
            self._tick()
            return {"ok": True}
        if action == "toggle_ai":
            self.ai.enabled = bool(payload.get("enabled", True))
            self._log_ai(None, "system", self.ai.mode, f"AI enabled={self.ai.enabled}")
            return {"ok": True, "mode": self.ai.mode}
        if action == "change_host_code":
            # Deliberately not supported. The code is fixed by the server config.
            return {"ok": False, "error": "Host code is configured server-side in HOST_CODE."}
        return {"ok": False, "error": f"Unknown action: {action}"}

    def dossier(self, participant_id: int) -> dict[str, Any]:
        row = self._participant(participant_id)
        if not row:
            return {}
        persona = self._persona_row(row)
        thoughts = [dict(r) for r in self.db.query("SELECT * FROM thoughts WHERE participant_id=? ORDER BY id DESC LIMIT 30", (participant_id,))]
        memories = [dict(r) for r in self.db.query("SELECT * FROM memories WHERE participant_id=? ORDER BY importance DESC, id DESC LIMIT 60", (participant_id,))]
        rels = self.db.query(
            """SELECT r.*, p.name, p.username FROM relationships r JOIN participants p
               ON p.id = CASE WHEN r.a=? THEN r.b ELSE r.a END
               WHERE r.a=? OR r.b=? ORDER BY ABS(r.score) DESC""",
            (participant_id, participant_id, participant_id),
        )
        votes_cast = [dict(r) for r in self.db.query("SELECT v.*, p.name AS target_name FROM votes v JOIN participants p ON p.id=v.target_id WHERE v.voter_id=? ORDER BY v.id DESC LIMIT 30", (participant_id,))]
        return {
            "participant": self._participant_public(row, host=True),
            "persona": persona,
            "thoughts": thoughts,
            "memories": memories,
            "relationships": [dict(r) for r in rels],
            "votes": votes_cast,
            "ai_log": [dict(r) for r in self.db.query("SELECT * FROM ai_log WHERE participant_id=? ORDER BY id DESC LIMIT 30", (participant_id,))],
            "voting_history": [dict(r) for r in self.db.query("SELECT v.*, p.name AS target_name FROM votes v JOIN participants p ON p.id=v.target_id WHERE v.voter_id=? ORDER BY v.id DESC LIMIT 40", (participant_id,))],
        }

    # ------------------------------------------------------------------
    # State serialization
    # ------------------------------------------------------------------
    def _participant_public(self, row: Any, host: bool = False) -> dict[str, Any]:
        sprites = json_load(row["sprites"], [])
        if not sprites:
            sprites = self.manifest.get(row["slug"], [])
        data = {
            "id": row["id"],
            "slug": row["slug"],
            "name": row["name"],
            "username": row["username"],
            "title": row["title"],
            "game": row["game"],
            "color": row["color"],
            "pronouns": row["pronouns"],
            "personality": row["personality"],
            "traits": json_load(row["traits"], []),
            "interests": json_load(row["interests"], []),
            "strengths": json_load(row["strengths"], []),
            "weaknesses": json_load(row["weaknesses"], []),
            "social_prefs": row["social_prefs"],
            "goal": row["goal"],
            "history": row["history"],
            "quote": row["quote"],
            "mood": row["mood"],
            "reputation": row["reputation"],
            "skulls": row["skulls"],
            "status": row["status"],
            "online": row["online"],
            "activity": row["activity"],
            "sprites": sprites,
            "sociability": round(row["sociability"], 2),
            "activity_rate": round(row["activity_rate"], 2),
            "eliminated_at": row["eliminated_at"],
            "eliminated_round": row["eliminated_round"],
        }
        if host:
            data["private_thought"] = row["private_thought"]
            data["strategy"] = row["strategy"]
            data["voice"] = row["voice"]
            data["stats"] = json_load(row["stats"], {})
        return data

    def _relationship_public(self, row: Any) -> dict[str, Any]:
        return {
            "a": row["a"], "b": row["b"], "type": row["type"],
            "score": row["score"], "trust": row["trust"],
            "notes": row["notes"], "updated_at": row["updated_at"],
        }

    def _conversation_public(self, row: Any, host: bool) -> dict[str, Any]:
        ids = json_load(row["participant_ids"], [])
        messages = self._recent_messages(row["id"], 8 if host else 1)
        preview = messages[-1]["content"] if messages else ""
        if row["type"] == "dm" and not host:
            preview = "ENCRYPTED PRIVATE THREAD"
        return {
            "id": row["id"], "type": row["type"], "title": row["title"],
            "participant_ids": ids, "created_at": row["created_at"],
            "last_message_at": row["last_message_at"], "preview": preview[:180],
            "message_count": self.db.one("SELECT COUNT(*) AS n FROM messages WHERE conversation_id=?", (row["id"],))["n"],
        }

    def get_state(self, host: bool = False) -> dict[str, Any]:
        exp_row = self.db.one("SELECT * FROM experiment WHERE id=1")
        exp = dict(exp_row) if exp_row else {}
        if exp.get("tiebreaker"):
            exp["tiebreaker"] = json_load(exp["tiebreaker"], None)
        participants = [self._participant_public(row, host) for row in self.db.query("SELECT * FROM participants ORDER BY id")]
        by_id = {p["id"]: p for p in participants}
        skull_rows = self.db.query(
            "SELECT id, skulls FROM participants WHERE status='active' AND skulls > 0 ORDER BY skulls DESC, id LIMIT 3"
        )
        top_skulled = [
            {"id": row["id"], "name": by_id.get(row["id"], {}).get("name", "UNKNOWN"), **({"skulls": row["skulls"]} if host else {})}
            for row in skull_rows
        ]
        if not host:
            for participant in participants:
                participant.pop("skulls", None)
        relationships = [self._relationship_public(row) for row in self.db.query("SELECT * FROM relationships ORDER BY ABS(score) DESC")]
        conversations_all = self.db.query("SELECT * FROM conversations ORDER BY last_message_at DESC")
        visible_conversations = []
        for row in conversations_all:
            if row["type"] == "dm" and not host:
                visible_conversations.append(self._conversation_public(row, host))
            else:
                visible_conversations.append(self._conversation_public(row, host))
        if host:
            message_rows = self.db.query("SELECT * FROM messages ORDER BY id DESC LIMIT 260")
        else:
            message_rows = self.db.query(
                """SELECT m.* FROM messages m JOIN conversations c ON c.id=m.conversation_id
                   WHERE c.type != 'dm' ORDER BY m.id DESC LIMIT 180"""
            )
        messages = []
        for row in reversed(message_rows):
            sender = by_id.get(row["sender_id"])
            messages.append({
                "id": row["id"], "conversation_id": row["conversation_id"],
                "sender_id": row["sender_id"], "sender_name": sender["name"] if sender else "THE HOST",
                "sender_username": sender["username"] if sender else "host",
                "sender_slug": sender["slug"] if sender else "host",
                "sender_color": sender["color"] if sender else "#d7d9df",
                "content": row["content"], "kind": row["kind"],
                "meta": json_load(row["meta"], {}), "created_at": row["created_at"],
            })
        posts = []
        for row in self.db.query("SELECT * FROM posts ORDER BY id DESC LIMIT 80"):
            author = by_id.get(row["participant_id"], {})
            comments = json_load(row["comments"], [])
            for comment in comments:
                cp = by_id.get(comment["participant_id"], {})
                comment["name"] = cp.get("name", "UNKNOWN")
                comment["slug"] = cp.get("slug", "")
                comment["color"] = cp.get("color", "#aaa")
            posts.append({
                "id": row["id"], "participant_id": row["participant_id"],
                "author": author.get("name", "UNKNOWN"), "username": author.get("username", "unknown"),
                "slug": author.get("slug", ""), "color": author.get("color", "#aaa"),
                "content": row["content"], "likes": json_load(row["likes"], []),
                "comments": comments, "tags": json_load(row["tags"], []),
                "created_at": row["created_at"],
            })
        rounds = []
        for row in self.db.query("SELECT * FROM rounds ORDER BY number DESC LIMIT 20"):
            starfallen = json_load(row["starfallen"], [])
            rounds.append({
                "number": row["number"], "challenge": row["challenge"], "status": row["status"],
                "starfallen": [{"id": pid, "name": by_id.get(pid, {}).get("name", "UNKNOWN")} for pid in starfallen],
                "dismissed_id": row["dismissed_id"], "dismissed_name": by_id.get(row["dismissed_id"], {}).get("name", "") if row["dismissed_id"] else "",
                "tiebreaker": json_load(row["tiebreaker"], None),
                "vote_counts": {by_id.get(int(k), {}).get("name", k): v for k, v in json_load(row["vote_counts"], {}).items()} if host else {},
                "created_at": row["created_at"], "completed_at": row["completed_at"],
            })
        votes = []
        if host:
            for row in self.db.query("SELECT * FROM votes WHERE kind='skull' ORDER BY id DESC LIMIT 600"):
                votes.append({
                    **dict(row),
                    "voter_name": by_id.get(row["voter_id"], {}).get("name", "UNKNOWN"),
                    "target_name": by_id.get(row["target_id"], {}).get("name", "UNKNOWN"),
                })
        current_votes = self.db.query("SELECT target_id, COUNT(*) AS n FROM votes WHERE round_number=? AND kind='skull' GROUP BY target_id", (exp.get("round_number", 1),))
        skull_board = sorted([
            {"id": row["target_id"], "name": by_id.get(row["target_id"], {}).get("name", "UNKNOWN"), "skulls": row["n"]}
            for row in current_votes
        ], key=lambda x: -x["skulls"])
        active_count = sum(1 for p in participants if p["status"] == "active")
        jury_count = sum(1 for p in participants if p["status"] == "jury")
        eliminated_count = sum(1 for p in participants if p["status"] == "eliminated")
        announcements = []
        for row in self.db.query("SELECT * FROM announcements ORDER BY id DESC LIMIT 24"):
            announcements.append(dict(row))
        events = []
        for row in self.db.query("SELECT * FROM events ORDER BY active DESC, id DESC LIMIT 60"):
            item = dict(row)
            item["meta"] = json_load(item["meta"], {})
            events.append(item)
        thoughts = []
        if host:
            for row in self.db.query("SELECT t.*, p.name, p.slug, p.username FROM thoughts t JOIN participants p ON p.id=t.participant_id ORDER BY t.id DESC LIMIT 80"):
                thoughts.append(dict(row))
        ai_log = []
        if host:
            for row in self.db.query("SELECT a.*, p.name FROM ai_log a LEFT JOIN participants p ON p.id=a.participant_id ORDER BY a.id DESC LIMIT 60"):
                ai_log.append(dict(row))
        relationships_by_participant: dict[int, list[dict]] = defaultdict(list)
        for rel in relationships:
            relationships_by_participant[rel["a"]].append(rel)
            relationships_by_participant[rel["b"]].append(rel)
        for participant in participants:
            participant["relationships"] = relationships_by_participant.get(participant["id"], [])
        current_round = exp.get("round_number", 1)
        keys = self._public_keys(host)
        camera_meta = self._meta_get("camera", {}) or {}
        drone_meta = self._meta_get("drone", {}) or {}
        venue = self._meta_get("venue_active")
        active_dilemma = self._meta_get("active_dilemma")
        finale = self._meta_get("finale")
        final_two = self._meta_get("final_two")
        jury_pool_ids = self._jury_pool()
        jury_pool = [
            {"id": pid, "name": by_id.get(pid, {}).get("name", "UNKNOWN"), "slug": by_id.get(pid, {}).get("slug", "")}
            for pid in jury_pool_ids
        ]
        missions = []
        for row in self.db.query("SELECT * FROM missions ORDER BY status='completed', id"):
            missions.append(dict(row))
        recordings = []
        for row in self.db.query("SELECT * FROM camera_log ORDER BY id DESC LIMIT 40"):
            item = dict(row)
            item["meta"] = json_load(item["meta"], {})
            recordings.append(item)
        audience_members = [self._audience_identity(row) for row in self._dismissed_audience_rows()]
        for row in self.db.query("SELECT * FROM audience_members ORDER BY id"):
            audience_members.append({
                "kind": "spectator",
                "id": None,
                "name": row["label"],
                "handle": row["handle"],
                "label": "AUDIENCE",
                "color": row["color"],
                "sprites": [],
                "round": None,
            })
        audience_messages = []
        for row in self.db.query("SELECT * FROM audience_messages ORDER BY id DESC LIMIT 120"):
            audience_messages.append(dict(row))
        audience_messages.reverse()
        return {
            "version": self.version(),
            "server_time": utcnow(),
            "host": host,
            "ai": {
                "mode": self.ai.mode,
                "enabled": self.ai.enabled,
                "active": self.ai.active,
                "model": self.ai.model if self.ai.active else "persona-simulation",
                "last_error": self.ai.last_error,
            },
            "experiment": exp,
            "rules": RULES_TEXT,
            "stats": {
                "total": len(participants),
                "active": active_count,
                "jury": jury_count,
                "eliminated": eliminated_count,
                "online": sum(1 for p in participants if p["online"] == "online" and p["status"] in ("active", "jury")),
                "alliances": sum(1 for r in relationships if r["type"] == "alliance"),
                "friendships": sum(1 for r in relationships if r["type"] == "friendship"),
                "rivalries": sum(1 for r in relationships if r["type"] in ("rivalry", "distrust")),
                "jury_target": JURY_SIZE,
                "jury_pool": len(jury_pool_ids),
                "final_two": FINAL_TWO,
            },
            "participants": participants,
            "relationships": relationships,
            "conversations": visible_conversations,
            "messages": messages,
            "posts": posts,
            "rounds": rounds,
            "votes": votes,
            "skull_board": skull_board if host else [],
            "top_skulled": top_skulled,
            "keys": keys,
            "camera": {
                "meta": camera_meta,
                "drone": drone_meta,
                "missions": missions,
                "recordings": recordings,
                "locations": CAMERA_LOCATIONS,
            },
            "jury": {
                "active": exp.get("status") == "jury",
                "pool": jury_pool,
                "finale": finale,
                "final_two": final_two,
            },
            "audience": {
                "messages": audience_messages,
                "members": audience_members,
                "spectators": sum(1 for m in audience_members if m["kind"] == "spectator"),
                "dismissed": sum(1 for m in audience_members if m["kind"] == "dismissed"),
                "message_count": len(audience_messages),
            },
            "venue": venue,
            "active_dilemma": active_dilemma,
            "announcements": announcements,
            "events": events,
            "thoughts": thoughts,
            "ai_log": ai_log,
            "dossier_count": len(thoughts),
            "current_round": current_round,
        }

    def host_meta(self) -> dict[str, Any]:
        spectators = self.db.one("SELECT COUNT(*) AS n FROM audience_members")
        return {
            "host_code_configured": bool(self.host_code),
            "ai_mode": self.ai.mode,
            "ai_active": self.ai.active,
            "ai_model": self.ai.model if self.ai.active else "persona-simulation",
            "tick_seconds": self.tick_seconds,
            "jury_size": JURY_SIZE,
            "final_two": FINAL_TWO,
            "tokens_active": len(self.tokens),
            "camera_locations": CAMERA_LOCATIONS,
            "twist_count": len(TWISTS),
            "crisis_count": len(CRISES),
            "dilemma_count": len(DILEMMAS),
            "mission_count": len(MISSIONS),
            "audience_spectators": spectators["n"] if spectators else 0,
        }
