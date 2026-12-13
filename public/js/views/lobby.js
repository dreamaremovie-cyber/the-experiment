/* THE EXPERIMENT — public lobby, room creation and the pre-start room lobby. */

import { icon, esc, toast, openModal, closeModal } from '../ui.js';
import { store } from '../store.js';

const STEPS = [
  {
    n: '01',
    title: 'The Skull Board',
    text: 'At the end of every round, the three most-skulled contestants become <strong>STARFALLEN</strong>.',
  },
  {
    n: '02',
    title: 'The Dismissal',
    text: 'The #1 most-skulled is dismissed — unless they hold a <strong>safety key</strong>. Then the board announces they are safe, and the next name falls.',
  },
  {
    n: '03',
    title: 'The Tiebreaker',
    text: 'At the end of an even round, the remaining starfallen nominate two people. Their profile cards alternate red and black until the red card dismisses one nominee.',
  },
  {
    n: '04',
    title: 'The Jury',
    text: 'At nine, Starfallen ends and the lights turn yellow. Each round, the most-skulled name joins the jury. At two, the jury casts one skull each — one finalist falls, one name is left standing.',
  },
];

function formatBriefing(compact = false) {
  return `
    <div class="format-panel ${compact ? 'format-panel--compact' : ''}">
      <div class="format-panel__head">
        <div class="rules-format">FORMAT: <span>STARFALLEN</span></div>
        ${compact ? '' : '<p class="format-panel__lead">Thirty contestants. One board. No trial. The room votes with skulls, and the board does the rest.</p>'}
      </div>
      <div class="format-grid">
        ${STEPS.map((step) => `
          <div class="format-step">
            <div class="format-step__top"><span class="format-step__n">${step.n}</span><span class="format-step__line"></span></div>
            <div class="format-step__title">${step.title}</div>
            <div class="format-step__text">${step.text}</div>
          </div>
        `).join('')}
      </div>
      <div class="format-panel__note">NO TRIAL. NO DEFENSE. THE BOARD IS THE ONLY VERDICT. THE EXPERIMENT DOES NOT CARE WHO DESERVES TO SURVIVE — IT ONLY COUNTS.</div>
    </div>`;
}

function brand() {
  return `
    <a class="brand landing__brand" href="./" aria-label="The Experiment lobby">
      <img class="brand__mark" src="assets/logo.svg" alt="">
      <span class="brand__word">
        <span class="brand__title">THE EXPERIMENT</span>
        <span class="brand__sub">FORMAT: STARFALLEN</span>
      </span>
    </a>`;
}

function footer(meta = '') {
  return `
    <footer class="site-footer landing__footer">
      <div class="site-footer__made">Made by <strong>Mychal and Arsema</strong></div>
      <div class="site-footer__meta">${esc(meta || 'A PRIVATE SOCIAL EXPERIMENT · THIRTY CONTESTANTS · NO TRIAL')}</div>
    </footer>`;
}

function statusChip(room) {
  if (room.status === 'live') return `<span class="chip chip--green"><span class="status-dot status-dot--online"></span>LIVE</span>`;
  if (room.status === 'ended') return `<span class="chip chip--red">ENDED</span>`;
  return `<span class="chip chip--gold"><span class="status-dot status-dot--away"></span>NOT STARTED</span>`;
}

function roomMeta(room) {
  if (room.status !== 'live' || !room.stats) return 'THE ROOM IS WAITING FOR ITS HOST';
  return `ROUND ${String(room.stats.round || 1).padStart(2, '0')} · ${room.stats.active} ACTIVE · ${room.stats.jury} JURY`;
}

function officialCard(room) {
  if (!room) {
    return `<div class="room-card room-card--official is-dim"><div class="room-card__top"><span class="room-card__kind">OFFICIAL</span>${statusChip({ status: 'ended' })}</div><div class="room-card__name">THE OFFICIAL EXPERIMENT</div><div class="room-card__meta">THE OFFICIAL ROOM IS UNAVAILABLE</div></div>`;
  }
  const live = room.status === 'live';
  return `
    <div class="room-card room-card--official">
      <div class="room-card__top">
        <span class="room-card__kind">OFFICIAL · ${esc(room.code)}</span>
        ${statusChip(room)}
      </div>
      <div class="room-card__name">${esc(room.name)}</div>
      <div class="room-card__meta">${roomMeta(room)}</div>
      <div class="room-card__actions">
        ${live
          ? `<button class="btn btn--red" type="button" data-enter="${esc(room.code)}">${icon('arrow')} ENTER THE OFFICIAL ROOM</button>`
          : room.status === 'ended'
            ? `<span class="room-card__wait">THIS EXPERIMENT HAS ENDED.</span>`
            : `<span class="room-card__wait">${icon('clock')} THE HOST HAS NOT OPENED THIS ROOM YET.</span>
               <button class="btn btn--gold" type="button" data-host-login="${esc(room.code)}">${icon('lock')} HOST: OPEN ROOM</button>`}
      </div>
    </div>`;
}

function roomCard(room) {
  const live = room.status === 'live';
  return `
    <div class="room-card ${live ? '' : 'is-dim'}">
      <div class="room-card__top">
        <span class="room-card__kind">${esc(room.kind === 'official' ? 'OFFICIAL' : 'PRIVATE ROOM')} · ${esc(room.code)}</span>
        ${statusChip(room)}
      </div>
      <div class="room-card__name">${esc(room.name)}</div>
      <div class="room-card__meta">${roomMeta(room)}</div>
      <div class="room-card__actions">
        ${live
          ? `<button class="btn btn--sm" type="button" data-enter="${esc(room.code)}">${icon('arrow')} ENTER</button>`
          : room.status === 'ended'
            ? `<span class="room-card__wait">ENDED</span>`
            : `<button class="btn btn--sm" type="button" data-enter="${esc(room.code)}">${icon('clock')} VIEW LOBBY</button>`}
      </div>
    </div>`;
}

/* ------------------------------------------------------------------ */
/* Landing                                                             */
/* ------------------------------------------------------------------ */

export function renderLanding() {
  const rooms = store.rooms || [];
  const official = rooms.find((r) => r.kind === 'official') || rooms.find((r) => r.code === store.officialCode);
  const others = rooms.filter((r) => r.kind !== 'official');
  const live = rooms.filter((r) => r.status === 'live').length;
  const waiting = rooms.filter((r) => r.status === 'lobby').length;

  return `
  <div class="landing">
    <div class="landing__atmosphere" aria-hidden="true">
      <div class="landing__halo landing__halo--a"></div>
      <div class="landing__halo landing__halo--b"></div>
      <div class="landing__rail"></div>
    </div>

    <header class="landing__nav">
      ${brand()}
      <div class="landing__nav-meta">
        <span class="landing__nav-stat"><b>${live}</b> LIVE</span>
        <span class="landing__nav-stat"><b>${waiting}</b> WAITING</span>
        <span class="landing__nav-stat"><b>30</b> PER ROOM</span>
      </div>
      <div class="landing__nav-actions">
        <button class="btn btn--sm" type="button" id="landing-host-login">${icon('lock')} HOST LOGIN</button>
        <button class="btn btn--red btn--sm" type="button" id="landing-create-jump">${icon('spark')} CREATE A ROOM</button>
      </div>
    </header>

    <main class="landing__main">
      <section class="landing__hero">
        <div class="landing__hero-copy">
          <div class="landing__eyebrow"><span class="pulse-dot"></span> PRIVATE EXPERIMENTAL PLATFORM · OBSERVER ACCESS</div>
          <h1 class="landing__title">THE<br><span>EXPERIMENT</span></h1>
          <p class="landing__lede">Thirty minds enter a room that remembers. They form loyalties, hold grudges, trade secrets and vote with skulls. Nothing starts until a host opens the door.</p>
          <div class="landing__hero-actions">
            <button class="btn btn--red" type="button" id="landing-create-jump-2">${icon('spark')} CREATE YOUR ROOM</button>
            <a class="btn" href="#format-briefing">${icon('flag')} READ THE FORMAT</a>
          </div>
          <div class="landing__fineprint">MAKE A ROOM OF YOUR OWN, OR WAIT FOR THE OFFICIAL ROOM TO OPEN.</div>
        </div>
        <div class="landing__hero-side">
          <div class="landing__side-label">THE OFFICIAL ROOM</div>
          ${officialCard(official)}
          <div class="landing__side-note">THE OFFICIAL EXPERIMENT DOES NOT START AUTOMATICALLY. THE HOST OPENS IT WITH THE SERVER CODE.</div>
        </div>
      </section>

      <section class="landing__format" id="format-briefing">
        ${formatBriefing(false)}
      </section>

      <section class="landing__rooms" id="rooms">
        <div class="landing__section-head">
          <div>
            <div class="landing__eyebrow">THE ROOMS</div>
            <h2 class="landing__section-title">Choose a room.<br><span>Or build one.</span></h2>
          </div>
          <div class="landing__section-note">ROOMS START ONLY WHEN THEIR HOST SAYS SO.</div>
        </div>

        <div class="room-grid">
          ${officialCard(official)}
          ${others.length ? others.map(roomCard).join('') : `
            <div class="room-card is-empty">
              <div class="room-card__kind">PRIVATE ROOMS</div>
              <div class="room-card__name">No one else has built a room yet.</div>
              <div class="room-card__meta">CREATE THE FIRST PRIVATE EXPERIMENT.</div>
            </div>`}
        </div>

        <div class="landing__forms">
          <div class="lobby-card">
            <div class="lobby-card__label">JOIN A ROOM</div>
            <h3 class="lobby-card__title">Have a code?</h3>
            <p class="lobby-card__text">Room codes are four letters or numbers. The host will open the room when the cast is ready.</p>
            <form class="inline-form" id="join-room-form">
              <input class="input" id="join-code" type="text" maxlength="4" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="ROOM CODE" aria-label="Room code">
              <button class="btn btn--red" type="submit">${icon('arrow')} JOIN</button>
            </form>
            <div class="form-error" id="join-error"></div>
          </div>

          <div class="lobby-card lobby-card--create" id="create-room">
            <div class="lobby-card__label">MAKE YOUR OWN</div>
            <h3 class="lobby-card__title">Open a room.</h3>
            <p class="lobby-card__text">Your room gets its own thirty contestants, its own board, and its own four-letter host code. Nothing is shared with the official room.</p>
            <form class="room-form" id="create-room-form">
              <label class="field">
                <span class="field__label">Room name</span>
                <input class="input" id="room-name" type="text" maxlength="36" autocomplete="off" placeholder="THE GLASS ATRIUM" aria-label="Room name">
              </label>
              <label class="field">
                <span class="field__label">Host code (optional · 4 letters)</span>
                <input class="input" id="room-host-code" type="text" maxlength="4" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="AUTO" aria-label="Host code, four letters">
              </label>
              <button class="btn btn--red btn--wide" type="submit" id="create-room-submit">${icon('spark')} CREATE ROOM</button>
              <div class="form-error" id="create-error"></div>
            </form>
          </div>
        </div>
      </section>
    </main>

    ${footer()}
  </div>`;
}

function openHostLogin(roomCode = store.officialCode) {
  const official = (store.rooms || []).find((r) => r.kind === 'official');
  const target = roomCode === store.officialCode && official ? official : (store.rooms || []).find((r) => r.code === roomCode);
  const label = target ? target.name : `ROOM ${roomCode}`;
  const body = `
    <div class="host-login">
      <div class="host-login__room">
        <span>ROOM</span>
        <strong>${esc(label)}</strong>
        <em>${esc(roomCode)}</em>
      </div>
      <p class="host-login__copy">Enter the four-letter host code for this room. The code works from any device; it is never sent to the contestants.</p>
      <form id="host-login-form">
        <div class="code-input" id="host-code-input">
          <input type="text" inputmode="text" maxlength="1" autocomplete="off" autocapitalize="characters" spellcheck="false" aria-label="Host code letter 1">
          <input type="text" inputmode="text" maxlength="1" autocomplete="off" autocapitalize="characters" spellcheck="false" aria-label="Host code letter 2">
          <input type="text" inputmode="text" maxlength="1" autocomplete="off" autocapitalize="characters" spellcheck="false" aria-label="Host code letter 3">
          <input type="text" inputmode="text" maxlength="1" autocomplete="off" autocapitalize="characters" spellcheck="false" aria-label="Host code letter 4">
        </div>
        <div class="form-error" id="host-login-error"></div>
        <button class="btn btn--red btn--wide" type="submit" id="host-login-submit">${icon('lock')} UNLOCK HOST ACCESS</button>
      </form>
      <div class="host-login__note">Not the host? You can still watch the room once it opens. Only the host can start it.</div>
    </div>`;
  openModal({
    eyebrow: 'HOST CLEARANCE',
    title: 'Open the room.',
    body,
    onMount(backdrop) {
      const form = backdrop.querySelector('#host-login-form');
      const inputs = Array.from(backdrop.querySelectorAll('#host-code-input input'));
      const error = backdrop.querySelector('#host-login-error');
      const submit = backdrop.querySelector('#host-login-submit');
      const value = () => inputs.map((input) => input.value.trim().toUpperCase()).join('');

      inputs.forEach((input, index) => {
        input.addEventListener('input', () => {
          input.value = input.value.replace(/[^a-zA-Z]/g, '').toUpperCase().slice(-1);
          if (input.value && index < inputs.length - 1) inputs[index + 1].focus();
          error.textContent = '';
        });
        input.addEventListener('keydown', (event) => {
          if (event.key === 'Backspace' && !input.value && index > 0) {
            inputs[index - 1].focus();
            inputs[index - 1].value = '';
            event.preventDefault();
          }
          if (event.key === 'Enter') {
            event.preventDefault();
            form.requestSubmit();
          }
        });
        input.addEventListener('paste', (event) => {
          event.preventDefault();
          const text = (event.clipboardData?.getData('text') || '').replace(/[^a-zA-Z]/g, '').toUpperCase();
          if (!text) return;
          text.slice(0, inputs.length).split('').forEach((char, i) => {
            if (inputs[i]) inputs[i].value = char;
          });
          inputs[Math.min(text.length, inputs.length - 1)]?.focus();
        });
      });

      form.addEventListener('submit', async (event) => {
        event.preventDefault();
        const code = value();
        if (code.length !== 4) {
          error.textContent = 'Enter all four letters.';
          return;
        }
        submit.disabled = true;
        error.textContent = '';
        try {
          await store.hostLogin(code, roomCode);
          closeModal();
          toast('Host clearance granted.', 'ok');
        } catch (err) {
          error.textContent = err.message;
          inputs.forEach((input) => { input.value = ''; });
          inputs[0]?.focus();
          submit.disabled = false;
        }
      });
      setTimeout(() => inputs[0]?.focus(), 80);
    },
  });
}

function bindEnterButtons(root) {
  root.querySelectorAll('[data-enter]').forEach((button) => {
    button.addEventListener('click', async () => {
      button.disabled = true;
      try {
        await store.openRoom(button.dataset.enter);
      } catch (error) {
        toast(error.message, 'error');
        button.disabled = false;
      }
    });
  });
  root.querySelectorAll('[data-host-login]').forEach((button) => {
    button.addEventListener('click', () => openHostLogin(button.dataset.hostLogin));
  });
}

export function mountLanding(root) {
  root.querySelector('#landing-host-login')?.addEventListener('click', () => openHostLogin(store.officialCode));
  const jump = (event) => {
    event?.preventDefault();
    root.querySelector('#create-room')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    setTimeout(() => root.querySelector('#room-name')?.focus(), 420);
  };
  root.querySelector('#landing-create-jump')?.addEventListener('click', jump);
  root.querySelector('#landing-create-jump-2')?.addEventListener('click', jump);
  bindEnterButtons(root);

  const joinForm = root.querySelector('#join-room-form');
  joinForm?.addEventListener('submit', async (event) => {
    event.preventDefault();
    const input = root.querySelector('#join-code');
    const error = root.querySelector('#join-error');
    const code = (input.value || '').trim().toUpperCase();
    if (!/^[A-Z0-9]{4}$/.test(code)) {
      error.textContent = 'Room codes are four letters or numbers.';
      return;
    }
    error.textContent = '';
    const submit = joinForm.querySelector('button');
    submit.disabled = true;
    try {
      await store.openRoom(code);
    } catch (err) {
      error.textContent = err.message;
      submit.disabled = false;
    }
  });

  const createForm = root.querySelector('#create-room-form');
  createForm?.addEventListener('submit', async (event) => {
    event.preventDefault();
    const name = root.querySelector('#room-name').value;
    const hostCode = root.querySelector('#room-host-code').value.trim().toUpperCase();
    const error = root.querySelector('#create-error');
    if (hostCode && !/^[A-Z]{4}$/.test(hostCode)) {
      error.textContent = 'Host code must be exactly four letters.';
      return;
    }
    error.textContent = '';
    const submit = root.querySelector('#create-room-submit');
    submit.disabled = true;
    try {
      await store.createRoom(name, hostCode);
      toast('Room created. Read the format, then open it when you are ready.', 'ok');
    } catch (err) {
      error.textContent = err.message;
      submit.disabled = false;
    }
  });

  return undefined;
}

/* ------------------------------------------------------------------ */
/* Room lobby (before the experiment starts)                           */
/* ------------------------------------------------------------------ */

export function renderRoomLobby() {
  const room = store.room || {};
  const host = Boolean(room.host_code);
  const live = room.status === 'live';
  const code = room.code || store.roomCode;
  const invite = `${location.origin}${location.pathname}?room=${encodeURIComponent(code)}`;
  return `
  <div class="landing lobby">
    <div class="landing__atmosphere" aria-hidden="true">
      <div class="landing__halo landing__halo--a"></div>
      <div class="landing__halo landing__halo--b"></div>
    </div>

    <header class="landing__nav">
      ${brand()}
      <div class="landing__nav-meta">
        <span class="landing__nav-stat"><b>${esc(code)}</b> ROOM CODE</span>
        <span class="landing__nav-stat"><b>30</b> WAITING</span>
      </div>
      <div class="landing__nav-actions">
        <button class="btn btn--ghost btn--sm" type="button" id="lobby-back">${icon('arrow')} ALL ROOMS</button>
        ${host ? `<span class="chip chip--gold">${icon('lock')} HOST</span>` : `<button class="btn btn--sm" type="button" id="lobby-host-login-top">${icon('lock')} HOST LOGIN</button>`}
      </div>
    </header>

    <main class="landing__main">
      <section class="lobby-hero">
        <div class="lobby-hero__copy">
          <div class="landing__eyebrow"><span class="pulse-dot"></span> ROOM LOBBY · ${live ? 'OPENING' : 'WAITING TO START'}</div>
          <h1 class="lobby-hero__title">${esc(room.name || 'A PRIVATE EXPERIMENT')}</h1>
          <div class="lobby-hero__meta">
            <span class="lobby-hero__code">${icon('flag')} ROOM ${esc(code)}</span>
            ${statusChip(room)}
          </div>
          <p class="landing__lede">${live
            ? 'The room is opening. The cast is arriving now.'
            : 'Thirty invitations are sealed. The room is assembled but the experiment has not started. Nothing is simulated until the host opens it.'}</p>
        </div>

        <div class="lobby-hero__panel">
          ${host ? `
            <div class="lobby-host">
              <div class="lobby-host__label">${icon('lock')} HOST CONTROL</div>
              <h2 class="lobby-host__title">${live ? 'The room is live.' : 'Ready when you are.'}</h2>
              <p class="lobby-host__text">${live
                ? 'This room is already running. Enter it to watch the board and use host controls.'
                : 'Starting creates the thirty contestants, the first skull round and a private simulation. It cannot be undone from the lobby.'}</p>
              <div class="lobby-host__code">
                <span>HOST CODE</span>
                <strong>${esc(room.host_code)}</strong>
                <em>FOUR LETTERS · WORKS ON ANY DEVICE</em>
              </div>
              <div class="lobby-host__actions">
                ${live
                  ? `<button class="btn btn--red btn--wide" type="button" id="lobby-enter">${icon('arrow')} ENTER THE ROOM</button>`
                  : `<button class="btn btn--red btn--wide" type="button" id="lobby-start">${icon('play')} START THE EXPERIMENT</button>`}
                <button class="btn btn--wide" type="button" id="lobby-copy">${icon('arrow')} COPY INVITE LINK</button>
              </div>
              <div class="form-error" id="lobby-error"></div>
              <div class="lobby-host__note">Share the room code, not the host code. Guests only need <strong>${esc(code)}</strong>.</div>
            </div>
          ` : `
            <div class="lobby-wait">
              <div class="lobby-wait__icon">${icon('clock')}</div>
              <div class="lobby-wait__label">THE ROOM HAS NOT STARTED</div>
              <h2 class="lobby-wait__title">Wait for the host.</h2>
              <p class="lobby-wait__text">The cast exists only after the host opens this room. Keep the code <strong>${esc(code)}</strong> — this page will open automatically when the experiment begins.</p>
              <div class="lobby-wait__actions">
                <button class="btn btn--red btn--wide" type="button" id="lobby-host-login">${icon('lock')} I HAVE THE HOST CODE</button>
                <button class="btn btn--wide" type="button" id="lobby-copy">${icon('arrow')} COPY INVITE LINK</button>
              </div>
              <div class="lobby-wait__note">Observers can watch the room once it opens. Private messages and thoughts stay hidden.</div>
            </div>
          `}
        </div>
      </section>

      <section class="landing__format">
        ${formatBriefing(true)}
      </section>

      <div class="lobby-back-row">
        <button class="btn btn--ghost" type="button" id="lobby-back-2">${icon('arrow')} BACK TO ALL ROOMS</button>
        <span class="lobby-back-row__meta">ROOM ${esc(code)} · ${esc((room.started_at || '').slice(0, 10) || 'NOT STARTED')}</span>
      </div>
    </main>

    ${footer(`ROOM ${code} · FORMAT STARFALLEN · ${host ? 'HOST CLEARANCE ACTIVE' : 'WAITING FOR THE HOST'}`)}
  </div>`;
}

export function mountRoomLobby(root) {
  const room = store.room || {};
  const code = room.code || store.roomCode;
  const host = Boolean(room.host_code);

  root.querySelectorAll('#lobby-back, #lobby-back-2').forEach((button) => {
    button.addEventListener('click', () => store.leaveRoom());
  });

  const hostLogin = () => openHostLogin(code);
  root.querySelectorAll('#lobby-host-login, #lobby-host-login-top').forEach((button) => button.addEventListener('click', hostLogin));

  root.querySelectorAll('#lobby-copy').forEach((button) => {
    button.addEventListener('click', async () => {
      const link = `${location.origin}${location.pathname}?room=${encodeURIComponent(code)}`;
      try {
        await navigator.clipboard.writeText(link);
        toast('Invite link copied.', 'ok');
      } catch (error) {
        toast(link, 'ok');
      }
    });
  });

  const lobbyError = root.querySelector('#lobby-error');
  root.querySelector('#lobby-start')?.addEventListener('click', async (event) => {
    const button = event.currentTarget;
    button.disabled = true;
    if (lobbyError) lobbyError.textContent = '';
    try {
      await store.startRoom();
      toast('The experiment has started.', 'ok');
    } catch (error) {
      if (lobbyError) lobbyError.textContent = error.message;
      button.disabled = false;
    }
  });

  root.querySelector('#lobby-enter')?.addEventListener('click', async (event) => {
    const button = event.currentTarget;
    button.disabled = true;
    try {
      await store.openRoom(code);
    } catch (error) {
      toast(error.message, 'error');
      button.disabled = false;
    }
  });

  return undefined;
}

/* ------------------------------------------------------------------ */
/* First-visit format briefing                                        */
/* ------------------------------------------------------------------ */

const FORMAT_KEY = 'te_format_seen_v1';

export function showFormatIntro(force = false) {
  const body = `
    <div class="rules-modal format-intro">
      <div class="rules-format">FORMAT: <span>STARFALLEN</span></div>
      <p class="rules-lead">Before a room opens, this is the only rule set. Thirty contestants enter. The room votes with skulls. The board decides who falls. Nothing starts until a host opens a room.</p>
      <div class="format-grid">
        ${STEPS.map((step) => `
          <div class="format-step">
            <div class="format-step__top"><span class="format-step__n">${step.n}</span><span class="format-step__line"></span></div>
            <div class="format-step__title">${step.title}</div>
            <div class="format-step__text">${step.text}</div>
          </div>
        `).join('')}
      </div>
      <div class="format-panel__note">NO TRIAL. NO DEFENSE. THE BOARD IS THE ONLY VERDICT. THE EXPERIMENT DOES NOT CARE WHO DESERVES TO SURVIVE — IT ONLY COUNTS.</div>
    </div>`;
  const foot = `
    <button class="btn btn--ghost" type="button" id="intro-skip">SKIP BRIEFING</button>
    <button class="btn btn--red" type="button" id="intro-enter">ENTER THE LOBBY ${icon('arrow')}</button>`;
  const markSeen = () => localStorage.setItem(FORMAT_KEY, '1');
  openModal({
    eyebrow: 'BEFORE ANYTHING ELSE',
    title: 'Read it once.',
    body,
    foot,
    wide: true,
    onClose: markSeen,
    onMount(backdrop) {
      backdrop.querySelector('#intro-skip')?.addEventListener('click', () => {
        markSeen();
        closeModal();
        if (force) toast('The format is always on the board.', 'ok');
      });
      backdrop.querySelector('#intro-enter')?.addEventListener('click', () => {
        markSeen();
        closeModal();
      });
    },
  });
}

export function maybeShowFormatIntro() {
  if (localStorage.getItem(FORMAT_KEY)) return;
  setTimeout(() => {
    if (store.screen === 'landing') showFormatIntro(false);
  }, 700);
}
