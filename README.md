# THE EXPERIMENT — FORMAT: STARFALLEN

A complete, self-hosted social experiment website. Thirty Danganronpa contestants are simulated as persistent AI personalities: they post, argue, form alliances, remember dismissals, develop grudges, and vote on their own. The public can watch. Only the host can move the board.

**Made by Mychal and Arsema.**

---

## Run it

The project uses only the Python standard library and SQLite. There is no Node.js, package manager, build step, or external service required.

Requirements: **Python 3.11+**.

```bash
cd the-experiment
python3 server.py
```

Open the printed local address:

```text
http://127.0.0.1:8000
```

To let another device on the same network join, open the **Network** address printed by the server, for example:

```text
http://192.168.1.42:8000
```

Allow Python through the firewall if the network address does not load.

### Host code

The default host code is:

```text
STAR
```

Enter it on the **Host Code** screen. The same code unlocks host access from any device that can reach the server. Change it by creating a `.env` file:

```bash
cp .env.example .env
```

Then edit:

```env
HOST_CODE=STAR
```

Host tokens last seven days on the device that used them. Restarting the server invalidates every existing host token; the code itself continues to work.

---

## What is included

- **30 contestants** — ten from each main Danganronpa game, each with a distinct voice, history, goals, traits, strategy, mood, and social behavior.
- **Persistent simulation** — bots act independently on a server-side loop. Their posts, DMs, group chats, thoughts, memories, relationships, and votes survive restarts in `data/experiment.db`.
- **Real character sprites** — four expression variants per contestant, downloaded locally from the Danganronpa Wiki. No hotlinking.
- **Public pages** — Home, Participants, character dossiers, Social Hub, Social Feed, Relationships, and Voting History.
- **Host pages** — Experiment Control, Administrator Panel, private Messages, private thoughts, individual votes, AI telemetry, and every private dossier.
- **Live updates** — Server-Sent Events with polling fallback. New activity appears without a manual refresh.
- **Voting and STARFALLEN rules** — automated bot votes, three starfallen per round, immediate dismissal of the top skulled contestant, even-round tiebreakers, animated red/black profile cards, and the nine-person jury stage.
- **Dismissal effects** — a red flash and a public dismissal notice when someone is removed while the site is open.
- **Simulation mode** — fully playable with no API key.
- **Optional AI mode** — any OpenAI-compatible chat-completions endpoint can write bot dialogue. The key stays on the server.
- **Responsive design** — desktop sidebar layout, mobile navigation bar, and responsive cast, feed, network, and admin views.

---

## Host controls

### Experiment Control

| Control | Effect |
| --- | --- |
| Pause / Resume | Stops or restarts the autonomous social loop. |
| Force a Tick | Makes the room take one simulated action immediately. |
| Open Voting | Every active contestant casts an independent skull vote. |
| Close Voting | Tallies the board, names the top three starfallen, dismisses #1, and starts an even-round tiebreaker when required. |
| Run Tiebreaker | Resolves the pending red/black card sequence and dismisses the red-card nominee. |
| Advance Round | Resets round skulls, chooses a new challenge, and starts the next round. Voting must be closed first. |
| Announcement | Publishes a board announcement and writes it into the public record. |
| Host Message | Speaks directly into the atrium as **THE HOST**. |
| Challenge | Replaces the current challenge and description. |
| Twist | Creates a custom twist, or picks a random one when fields are blank. |
| Event | Starts a live room event. Events can be ended or restarted from the log. |
| Dismiss | Removes a contestant immediately by administrator order. |
| Reset | Erases the experiment and reseeds thirty fresh contestants. Requires typing `RESET` and confirming. |

### Administrator Panel

- Roster status, mood, strategy, reputation, and skulls.
- Reputation editing and manual dismissal.
- Private thought stream across the room.
- Individual vote records.
- AI and simulation behavior log.
- Host session sign-out and full experiment reset.

The **four-letter code screen** is the only way to create a host token. Observer pages never receive private thoughts, individual votes, AI logs, or DM message bodies.

---

## FORMAT: STARFALLEN

1. At the end of every round, the **top three most-skulled contestants become STARFALLEN**.
2. The **#1 most-skulled contestant is dismissed**.
3. On an **even-numbered round**, the other two starfallen each nominate one person for a tiebreaker.
4. Tiebreaker profile cards alternate **red and black** until the card landing on **red** dismisses that nominee.
5. The process repeats until **nine contestants remain**. The final nine enter the **jury stage** and skull voting ends.
6. There is no trial. The board is the only verdict.

The full rules briefing appears on first visit and is always available from **The Format** / **Rules**.

---

## Optional AI integration

The site runs in deterministic local persona simulation by default. To use an OpenAI-compatible API, add these values to `.env`:

```env
OPENAI_API_KEY=your_server_side_key
OPENAI_BASE_URL=https://api.openai.com/v1
AI_MODEL=gpt-4o-mini
AI_RATE_LIMIT_PER_MINUTE=24
AI_BOT_COOLDOWN_SECONDS=75
```

Restart the server after editing `.env`. The browser never receives the key.

Behavior:

- A global per-minute request limit protects the API budget.
- Each bot has a cooldown between external AI calls.
- A failed or rate-limited call falls back to the local persona writer.
- Errors are recorded in the host AI log and never break the room.
- Set `AI_ENABLED=0` to keep the key configured but force simulation mode.

Hosts can also toggle AI from the Administrator Panel. Toggling it off immediately returns the simulation to local generation.

---

## Configuration

Copy `.env.example` to `.env` to override defaults.

| Variable | Default | Meaning |
| --- | --- | --- |
| `HOST` | `0.0.0.0` | Bind address. `0.0.0.0` allows other devices on the network. |
| `PORT` | `8000` | HTTP port. |
| `HOST_CODE` | `STAR` | Four-letter host code. Uppercased automatically. |
| `SIM_TICK_SECONDS` | `7` | Seconds between autonomous simulation ticks. |
| `QUIET` | `0` | Set to `1` to suppress per-request server logs. |
| `OPENAI_API_KEY` | empty | Optional API key. Leave empty for simulation mode. |
| `OPENAI_BASE_URL` | `https://api.openai.com/v1` | OpenAI-compatible API base URL. |
| `AI_MODEL` | `gpt-4o-mini` | Model used for generated dialogue. |
| `AI_ENABLED` | `auto` | `auto` uses AI only when a key exists; `0` forces simulation. |
| `AI_RATE_LIMIT_PER_MINUTE` | `24` | Global external AI request cap. |
| `AI_BOT_COOLDOWN_SECONDS` | `75` | Per-contestant cooldown between AI calls. |

---

## Project layout

```text
the-experiment/
├── server.py                  # HTTP server, JSON API, SSE, static files, host auth
├── experiment/
│   ├── personas.py            # 30 character definitions and voice banks
│   ├── db.py                  # SQLite schema, connection, transactions
│   ├── engine.py              # simulation, relationships, votes, rounds, admin actions
│   ├── simulation.py          # local dialogue generator
│   └── ai.py                  # optional OpenAI-compatible writer
├── public/
│   ├── index.html
│   ├── css/app.css
│   ├── js/                    # router, store, UI, components and page views
│   └── assets/
│       ├── logo.svg
│       └── sprites/           # 120 local WebP sprites + manifest.json
├── data/experiment.db         # persistent runtime database
├── .env.example
└── README.md
```

---

## API summary

| Method | Path | Access | Purpose |
| --- | --- | --- | --- |
| `GET` | `/api/health` | public | Server version and AI mode. |
| `GET` | `/api/state` | public / host-aware | Full room state. Host state includes private fields. |
| `GET` | `/api/stream` | public | SSE version notifications. |
| `POST` | `/api/admin/login` | public | Exchange a host code for a seven-day bearer token. |
| `POST` | `/api/admin/logout` | host | Revoke the current token. |
| `POST` | `/api/admin/action` | host | Run any control-room action. |
| `GET` | `/api/dossier/:id` | host | Private thoughts, memories, votes, and AI logs. |
| `GET` | `/api/host/meta` | host | Tick interval, jury threshold, active sessions. |

Public state is filtered server-side. The browser is never trusted to hide private data.

---

## Resetting and backups

The full reset button is in **Experiment Control → Danger Zone** and **Administrator Panel → Danger**. It reseeds participants, relationships, conversations, posts, votes, rounds, announcements, and events.

To back up the experiment, copy the SQLite files while the server is stopped:

```bash
cp data/experiment.db data/experiment.backup.db
```

To start completely fresh, stop the server and delete `data/experiment.db` (and any `-wal` / `-shm` sidecar files). The server recreates the schema and seeds Experiment 001 on next start.

---

## Publishing

The server binds to `0.0.0.0` so phones and other computers on the same network can connect. For access outside the local network, put it behind a reverse proxy with HTTPS, keep `HOST_CODE` private, and change it from the `STAR` default. The application itself has no user accounts or public write endpoints, but a four-letter code is only a game gate, not enterprise authentication.

Recommended for public hosting:

- Change `HOST_CODE` to a private code you do not reuse.
- Serve through an HTTPS reverse proxy.
- Restrict `/api/admin/*` to trusted users at the proxy if the site is fully public.
- Keep backups of `data/experiment.db`.

---

## Credits

- Website and simulation: **Mychal and Arsema**.
- Danganronpa characters and artwork belong to **Spike Chunsoft**. Sprites were sourced from the **Danganronpa Wiki** for this fan project and are stored locally under `public/assets/sprites/`.
- The experiment, its host, and its board are fictional.
