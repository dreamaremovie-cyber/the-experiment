/* THE EXPERIMENT — app shell, navigation, rules briefing and host menu. */

import { icon, esc, phaseLabel, experimentState, openModal, closeModal, toast } from './ui.js';
import { store } from './store.js';

const NAV = [
  {
    label: 'THE ROOM',
    items: [
      { route: 'home', label: 'HOME', icon: 'home', href: '#/home' },
      { route: 'participants', label: 'PARTICIPANTS', icon: 'users', href: '#/participants', count: (s) => s.stats.active },
      { route: 'social', label: 'SOCIAL HUB', icon: 'chat', href: '#/social' },
      { route: 'audience', label: 'THE AUDIENCE', icon: 'eye', href: '#/audience', count: (s) => (s.audience ? s.audience.members.length : 0) },
      { route: 'messages', label: 'MESSAGES', icon: 'chat', href: '#/messages', hostOnly: true },
      { route: 'feed', label: 'SOCIAL FEED', icon: 'feed', href: '#/feed', count: (s) => s.posts.length },
      { route: 'relationships', label: 'RELATIONSHIPS', icon: 'network', href: '#/relationships' },
    ],
  },
  {
    label: 'THE BOARD',
    items: [
      { route: 'control', label: 'EXPERIMENT CONTROL', icon: 'control', href: '#/control', hostOnly: true },
      { route: 'camera', label: 'CAMERA MODE', icon: 'camera', href: '#/camera' },
      { route: 'voting', label: 'VOTING HISTORY', icon: 'skull', href: '#/voting', count: (s) => s.rounds.length },
    ],
  },
  {
    label: 'HOST',
    items: [
        { route: 'admin', label: 'ADMINISTRATOR', icon: 'admin', href: '#/admin', hostOnly: true },
    ],
  },
];

function crumbFor(route, state, params) {
  switch (route) {
    case 'home': return ['THE EXPERIMENT', 'HOME'];
    case 'participants': return ['THE ROOM', 'PARTICIPANTS'];
    case 'profile': {
      const p = state.participants.find((x) => x.id === Number(params.id));
      return ['PARTICIPANTS', p ? p.name.toUpperCase() : 'DOSSIER'];
    }
    case 'social': return ['THE ROOM', 'SOCIAL HUB'];
    case 'audience': return ['THE ROOM', 'THE AUDIENCE'];
    case 'messages': return ['THE ROOM', 'PRIVATE MESSAGES'];
    case 'feed': return ['THE ROOM', 'SOCIAL FEED'];
    case 'relationships': return ['THE ROOM', 'RELATIONSHIP NETWORK'];
    case 'control': return ['THE BOARD', 'EXPERIMENT CONTROL'];
    case 'camera': return ['THE BOARD', 'CAMERA MODE'];
    case 'voting': return ['THE BOARD', 'VOTING HISTORY'];
    case 'admin': return ['HOST', 'ADMINISTRATOR PANEL'];
    case 'login': return ['HOST', 'CLEARANCE'];
    default: return ['THE EXPERIMENT'];
  }
}

function navMarkup(state, route) {
  const host = store.host;
  const active = route === 'profile' ? 'participants' : route;
  return NAV.map((group) => `
    <div class="nav__label">${group.label}</div>
    ${group.items.map((item) => {
      const isActive = active === item.route;
      const locked = item.hostOnly && !host;
      const count = item.count ? item.count(state) : null;
      return `<a class="nav__link ${isActive ? 'is-active' : ''} ${locked ? 'is-locked' : ''}" href="${item.href}">
        ${icon(item.icon, 'nav__icon')}
        <span class="nav__text">${item.label}</span>
        ${locked ? `<span class="nav__count">${icon('lock')}</span>` : count != null ? `<span class="nav__count">${Number(count) || 0}</span>` : ''}
      </a>`;
    }).join('')}
  `).join('');
}

export function shell(state, route, params, content) {
  const exp = state.experiment || {};
  const room = state.room || {};
  const live = experimentState(exp);
  const crumbs = crumbFor(route, state, params || {});
  const host = store.host;
  const roomCode = room.code || store.roomCode || '—';
  const roomName = room.name || `EXPERIMENT ${String(exp.number || 1).padStart(3, '0')}`;

  return `
  <div class="shell">
    <aside class="sidebar" id="sidebar">
      <div class="sidebar__top">
        <a class="brand" href="#/home" aria-label="The Experiment home">
          <img class="brand__mark" src="assets/logo.svg" alt="">
          <span class="brand__word">
            <span class="brand__title">THE EXPERIMENT</span>
            <span class="brand__sub">FORMAT: STARFALLEN</span>
          </span>
        </a>
        <div class="sidebar__experiment">
          <div class="sidebar__experiment-row">
            <span class="sidebar__experiment-label">ROOM</span>
            <span class="sidebar__experiment-value">${esc(roomCode)}</span>
          </div>
          <div class="sidebar__experiment-name" title="${esc(roomName)}">${esc(roomName)}</div>
          <div class="sidebar__experiment-meta">ROUND ${String(exp.round_number || 1).padStart(2, '0')} · ${phaseLabel(exp.phase)}</div>
        </div>
      </div>
      <nav class="nav" aria-label="Primary">
        ${navMarkup(state, route)}
        <div class="nav__label">BRIEFING</div>
        <button class="nav__link" type="button" id="rules-btn" style="width:100%;text-align:left;background:transparent">
          ${icon('flag', 'nav__icon')}
          <span class="nav__text">THE FORMAT</span>
        </button>
        <button class="nav__link" type="button" id="all-rooms-btn" style="width:100%;text-align:left;background:transparent">
          ${icon('arrow', 'nav__icon')}
          <span class="nav__text">ALL ROOMS</span>
        </button>
      </nav>
      <div class="sidebar__bottom">
        <button class="host-card ${host ? 'is-host' : ''}" type="button" id="host-card" style="width:100%;text-align:left;background:transparent">
          <span class="host-card__dot"></span>
          <span class="host-card__text">
            <span class="host-card__label">${host ? 'HOST ACCESS GRANTED' : 'CLEARANCE REQUIRED'}</span>
            <span class="host-card__value">${host ? 'THE HOST' : 'ENTER CODE'}</span>
          </span>
          ${icon(host ? 'logout' : 'lock', 'host-card__icon')}
        </button>
        <div class="sidebar__fineprint">A PRIVATE SOCIAL EXPERIMENT<br><span>THIRTY CONTESTANTS · NO TRIAL</span></div>
      </div>
    </aside>

    <div class="main">
      <header class="topbar">
        <button class="icon-btn menu-btn" type="button" id="menu-btn" aria-label="Open navigation">${icon('menu')}</button>
        <div class="topbar__crumbs">
          ${crumbs.map((crumb, i) => `${i ? '<span class="crumb-sep"></span>' : ''}<span class="crumb ${i === crumbs.length - 1 ? 'is-current' : ''}">${esc(crumb)}</span>`).join('')}
        </div>
        <div class="topbar__spacer"></div>
        <span class="topbar__room" title="Room code">ROOM ${esc(roomCode)}</span>
        <span class="live-pill ${live.live}"><span class="pulse-dot"></span>${live.label}</span>
        <span class="topbar__clock" id="te-clock">--:--:--</span>
        <button class="topbar__host ${host ? 'is-host' : ''}" type="button" id="host-btn">
          ${icon('lock')}<span>${host ? 'HOST ACCESS' : 'HOST CODE'}</span>
        </button>
      </header>

      <main class="view" id="view">${content}</main>

      <footer class="site-footer">
        <div class="site-footer__made">Made by <strong>Mychal and Arsema</strong></div>
        <div class="site-footer__meta">
          ROOM ${esc(roomCode)} · FORMAT STARFALLEN · <a href="#/voting">THE BOARD</a> · <button type="button" id="footer-rules" style="background:none;border:0;color:#89909e;font:inherit;letter-spacing:inherit;padding:0">RULES</button>
        </div>
      </footer>
    </div>
  </div>

  <div class="mobilebar">
    <a href="#/home" class="${route === 'home' ? 'is-active' : ''}">${icon('home')}<span>HOME</span></a>
    <a href="#/participants" class="${route === 'participants' || route === 'profile' ? 'is-active' : ''}">${icon('users')}<span>CAST</span></a>
    <a href="#/social" class="${route === 'social' ? 'is-active' : ''}">${icon('chat')}<span>SOCIAL</span></a>
    <a href="#/audience" class="${route === 'audience' ? 'is-active' : ''}">${icon('eye')}<span>AUDIENCE</span></a>
    <a href="#/feed" class="${route === 'feed' ? 'is-active' : ''}">${icon('feed')}<span>FEED</span></a>
    <a href="#/voting" class="${route === 'voting' ? 'is-active' : ''}">${icon('skull')}<span>BOARD</span></a>
  </div>`;
}

export function bindShell(root) {
  const menu = root.querySelector('#menu-btn');
  const sidebar = root.querySelector('#sidebar');
  if (menu && sidebar) {
    menu.addEventListener('click', () => sidebar.classList.toggle('is-open'));
    sidebar.addEventListener('click', (event) => {
      if (event.target.closest('a')) sidebar.classList.remove('is-open');
    });
  }
  const hostCard = root.querySelector('#host-card');
  if (hostCard) hostCard.addEventListener('click', showHostMenu);
  const hostBtn = root.querySelector('#host-btn');
  if (hostBtn) hostBtn.addEventListener('click', showHostMenu);
  root.querySelector('#rules-btn')?.addEventListener('click', () => showRules(true));
  root.querySelector('#footer-rules')?.addEventListener('click', () => showRules(true));
  root.querySelector('#all-rooms-btn')?.addEventListener('click', () => store.leaveRoom());
}

export function showHostMenu() {
  if (!store.host) {
    location.hash = '#/login';
    return;
  }
  const state = store.state;
  const exp = state.experiment || {};
  const room = state.room || {};
  const body = `
    <div class="stack">
      <div class="observer-note host-note">${icon('admin')} HOST CLEARANCE ACTIVE. PRIVATE DOSSIERS, VOTES AND THOUGHTS ARE VISIBLE TO YOU.</div>
      <div class="kv"><span class="kv__k">Room</span><span class="kv__v">${esc(room.name || 'PRIVATE ROOM')} · ${esc(room.code || store.roomCode)}</span></div>
      <div class="kv"><span class="kv__k">Experiment</span><span class="kv__v">Experiment ${String(exp.number || 1).padStart(3, '0')} · Round ${String(exp.round_number || 1).padStart(2, '0')}</span></div>
      <div class="kv"><span class="kv__k">Phase</span><span class="kv__v">${esc(phaseLabel(exp.phase))}${exp.paused ? ' · PAUSED' : ''}</span></div>
      <div class="kv"><span class="kv__k">AI mode</span><span class="kv__v">${esc(state.ai.mode)} · ${esc(state.ai.model)}</span></div>
      <div class="kv"><span class="kv__k">Remaining</span><span class="kv__v">${state.stats.active} active · ${state.stats.jury} jury · ${state.stats.eliminated} dismissed</span></div>
    </div>`;
  const foot = `
    <a class="btn btn--sm" href="#/admin">ADMIN PANEL</a>
    <a class="btn btn--sm" href="#/control">EXPERIMENT CONTROL</a>
    <button class="btn btn--sm" type="button" id="host-rules">RULES</button>
    <button class="btn btn--sm" type="button" id="host-rooms">ALL ROOMS</button>
    <button class="btn btn--sm btn--red" type="button" id="host-logout">SIGN OUT</button>`;
  openModal({
    eyebrow: 'HOST CLEARANCE',
    title: 'The host is watching.',
    body,
    foot,
    onMount(backdrop) {
      backdrop.querySelector('#host-rules')?.addEventListener('click', () => {
        closeModal();
        showRules(true);
      });
      backdrop.querySelector('#host-rooms')?.addEventListener('click', () => {
        closeModal();
        store.leaveRoom();
      });
      backdrop.querySelector('#host-logout')?.addEventListener('click', async () => {
        closeModal();
        await store.logout();
        toast('Host access closed.', 'ok');
        location.hash = '#/home';
      });
    },
  });
}

export function showRules(force = false) {
  const state = store.state;
  const rules = (state && state.rules) || '';
  const body = `
    <div class="rules-modal">
      <div class="rules-format">FORMAT: <span>STARFALLEN</span></div>
      <p class="rules-lead">Every round, the board decides. There is no trial, no defense, and no appeal. Three names rise. One name falls. On even rounds, two more are dragged into the light.</p>
      <div class="rules-flow">
        <div class="rules-step">
          <div class="rules-step__n">01</div>
          <div class="rules-step__title">The Skull Board</div>
          <div class="rules-step__text">At the end of each round, the top three most-skulled contestants become <strong>STARFALLEN</strong>.</div>
        </div>
        <div class="rules-step">
          <div class="rules-step__n">02</div>
          <div class="rules-step__title">The Dismissal</div>
          <div class="rules-step__text">The #1 most-skulled is dismissed immediately. Unless they hold a <strong>safety key</strong> — then the board announces they are safe and the next name falls.</div>
        </div>
        <div class="rules-step">
          <div class="rules-step__n">03</div>
          <div class="rules-step__title">The Tiebreaker</div>
          <div class="rules-step__text">On an even round, the remaining two starfallen each nominate one person. Profile cards alternate red and black until the red card dismisses one nominee.</div>
        </div>
        <div class="rules-step">
          <div class="rules-step__n">04</div>
          <div class="rules-step__title">The Jury</div>
          <div class="rules-step__text">At nine, Starfallen ends and the lights turn yellow. Each jury round eliminates the most-skulled contestant, who joins the jury. At two, the jury casts one skull each — the most-voted finalist falls, and one name is left standing.</div>
        </div>
      </div>
      <div class="rules-footnote">NO TRIAL. NO DEFENSE. THE BOARD IS THE ONLY VERDICT. THE EXPERIMENT DOES NOT CARE WHO DESERVES TO SURVIVE — IT ONLY COUNTS.</div>
      <pre style="white-space:pre-wrap;margin:18px 0 0;padding:15px;border:1px solid rgba(200,208,224,.1);background:rgba(4,6,10,.5);font:400 9px/1.8 var(--mono);letter-spacing:.04em;color:#8b92a0">${esc(rules)}</pre>
      <div class="rules-sign">
        <span>EXPERIMENT ${String((state && state.experiment.number) || 1).padStart(3, '0')} · HOST: THE BOARD · THIRTY CONTESTANTS</span>
        <button class="btn btn--red btn--sm" type="button" id="rules-accept">ENTER THE ROOM</button>
      </div>
    </div>`;
  openModal({
    eyebrow: 'FORMAT BRIEFING',
    title: 'Read it once.',
    body,
    wide: true,
    onClose() {
      localStorage.setItem('te_rules_seen_v1', '1');
    },
    onMount(backdrop) {
      backdrop.querySelector('#rules-accept')?.addEventListener('click', () => {
        localStorage.setItem('te_rules_seen_v1', '1');
        closeModal();
        if (force) toast('The rules are always on the board.', 'ok');
      });
    },
  });
  return rules;
}

export function maybeShowRules() {
  if (localStorage.getItem('te_rules_seen_v1')) return;
  setTimeout(() => {
    localStorage.setItem('te_rules_seen_v1', '1');
    showRules(false);
  }, 700);
}
