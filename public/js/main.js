/* THE EXPERIMENT — application bootstrap, room lobby, router and live updates. */

import { store } from './store.js';
import { shell, bindShell } from './components.js';
import { icon, toast } from './ui.js';
import * as landing from './views/lobby.js';
import * as home from './views/home.js';
import * as cast from './views/participants.js';
import * as social from './views/social.js';
import * as feed from './views/feed.js';
import * as network from './views/relationships.js';
import * as control from './views/control.js';
import * as voting from './views/voting.js';
import * as camera from './views/camera.js';
import * as audience from './views/audience.js';
import * as admin from './views/admin.js';
import * as login from './views/login.js';

const app = document.getElementById('app');

const VALID = new Set(['home', 'participants', 'profile', 'social', 'messages', 'feed', 'relationships', 'control', 'voting', 'camera', 'audience', 'admin', 'login']);

let currentCleanup = null;
let lastRouteKey = '';
let pendingRender = false;
let loadTimer = null;
let booted = false;
let seenEliminated = new Set();
let dismissalsPrimed = false;
let flashLayer = null;
let stream = null;
let streamRoom = '';
let lastRoomCode = '';
let lastScreen = '';

/* ------------------------------------------------------------------ */
/* Routing                                                            */
/* ------------------------------------------------------------------ */

function parseRoute() {
  const raw = location.hash.replace(/^#\/?/, '') || 'home';
  const [pathPart, queryPart] = raw.split('?');
  const parts = pathPart.split('/').filter(Boolean);
  let name = parts[0] || 'home';
  const params = {};
  const query = new URLSearchParams(queryPart || '');
  query.forEach((value, key) => { params[key] = value; });

  if (name === 'participant') {
    name = 'profile';
    params.id = parts[1] || params.id || '';
  } else if (name === 'profile') {
    params.id = params.id || parts[1] || '';
  }
  if (!VALID.has(name)) name = 'home';
  return { name, params };
}

function routeKey(route) {
  return `${route.name}:${route.params.id || ''}:${route.params.c || ''}`;
}

/* ------------------------------------------------------------------ */
/* Boot and shell                                                     */
/* ------------------------------------------------------------------ */

function bootMarkup(message = 'CALIBRATING THE ROOM', error = '') {
  return `
    <div class="boot">
      <div class="boot__mark"><img src="assets/logo.svg" alt="" width="54" height="54"></div>
      <div class="boot__eyebrow">PRIVATE EXPERIMENTAL PLATFORM</div>
      <div class="boot__title">THE EXPERIMENT</div>
      <div class="boot__status"><span class="pulse-dot"></span> ${error ? 'CONNECTION LOST' : message}</div>
      ${error ? `<div class="dim mono" style="font-size:8px;max-width:420px;line-height:1.8;letter-spacing:.08em">${error}</div><button class="btn btn--sm btn--red" type="button" id="boot-retry" style="margin-top:14px">${icon('refresh')} RECONNECT</button>` : ''}
    </div>`;
}

function isEditing() {
  const el = document.activeElement;
  if (!el || !el.matches) return false;
  return el.matches('input, textarea, select') && Boolean(el.closest('#app'));
}

function captureFields() {
  const map = {};
  app.querySelectorAll('input[id], textarea[id], select[id]').forEach((el) => {
    map[el.id] = { value: el.value, checked: el.checked };
  });
  return map;
}

function restoreFields(map) {
  Object.entries(map).forEach(([id, saved]) => {
    const el = document.getElementById(id);
    if (!el) return;
    if (el.type === 'checkbox' || el.type === 'radio') el.checked = saved.checked;
    else el.value = saved.value;
  });
}

function renderView(route, state) {
  if (route.name === 'login') return login.render(state);
  switch (route.name) {
    case 'home': return home.render(state);
    case 'participants': return cast.render(state, {});
    case 'profile': return cast.render(state, route.params);
    case 'social': return social.render(state, route.params, 'social');
    case 'messages': return social.render(state, route.params, 'messages');
    case 'feed': return feed.render(state);
    case 'relationships': return network.render(state);
    case 'control': return control.render(state);
    case 'voting': return voting.render(state);
    case 'camera': return camera.render(state);
    case 'audience': return audience.render(state);
    case 'admin': return admin.render(state);
    default: return home.render(state);
  }
}

function mountView(route, state) {
  if (route.name === 'login') return login.mount(app, state, route.params);
  switch (route.name) {
    case 'home': return home.mount(app, state, route.params);
    case 'participants': return cast.mount(app, state, {});
    case 'profile': return cast.mount(app, state, route.params);
    case 'social': return social.mount(app, state, route.params, 'social');
    case 'messages': return social.mount(app, state, route.params, 'messages');
    case 'feed': return feed.mount(app, state, route.params);
    case 'relationships': return network.mount(app, state, route.params);
    case 'control': return control.mount(app, state, route.params);
    case 'voting': return voting.mount(app, state, route.params);
    case 'camera': return camera.mount(app, state, route.params);
    case 'audience': return audience.mount(app, state, route.params);
    case 'admin': return admin.mount(app, state, route.params);
    default: return undefined;
  }
}

function updateClock() {
  const el = document.getElementById('te-clock');
  if (!el) return;
  const now = new Date();
  el.textContent = now.toLocaleTimeString([], { hour12: false });
}

function clearView() {
  if (typeof currentCleanup === 'function') {
    try { currentCleanup(); } catch (error) { /* noop */ }
  }
  currentCleanup = null;
}

function render(force = false) {
  if (!store.ready) {
    if (!app.querySelector('.boot')) app.innerHTML = bootMarkup(store.loadError || 'OPENING THE LOBBY', store.loadError);
    return;
  }

  if (isEditing() && !force) {
    pendingRender = true;
    return;
  }

  const screen = store.screen;
  const roomCode = store.roomCode;

  if (screen !== 'app') {
    const fields = captureFields();
    const scrollY = window.scrollY;
    clearView();
    pendingRender = false;
    if (screen === 'lobby') {
      app.innerHTML = landing.renderRoomLobby();
      currentCleanup = landing.mountRoomLobby(app) || null;
    } else {
      app.innerHTML = landing.renderLanding();
      currentCleanup = landing.mountLanding(app) || null;
    }
    restoreFields(fields);
    if (lastScreen !== screen || lastRoomCode !== roomCode) window.scrollTo(0, 0);
    else if (scrollY > 0) window.scrollTo(0, scrollY);
    lastScreen = screen;
    lastRoomCode = roomCode;
    lastRouteKey = '';
    syncStream();
    return;
  }

  const state = store.state;
  if (!state) {
    if (!app.querySelector('.boot')) app.innerHTML = bootMarkup('WAITING FOR THE ROOM');
    return;
  }

  const route = parseRoute();
  const key = routeKey(route);
  const routeChanged = key !== lastRouteKey;
  const roomChanged = lastRoomCode !== roomCode;

  clearView();

  const fields = captureFields();
  const scrollY = window.scrollY;
  try {
    if (route.name === 'login') {
      app.innerHTML = renderView(route, state);
    } else {
      app.innerHTML = shell(state, route.name, route.params, renderView(route, state));
      bindShell(app);
    }
    restoreFields(fields);
    currentCleanup = mountView(route, state) || null;
    if (!routeChanged) {
      const view = app.querySelector('#view');
      if (view) view.style.animation = 'none';
    }
    updateClock();
    if (routeChanged || roomChanged) {
      window.scrollTo(0, 0);
      lastRouteKey = key;
    } else if (scrollY > 0) {
      window.scrollTo(0, scrollY);
    }
    lastScreen = screen;
    lastRoomCode = roomCode;
    syncStream();
  } catch (error) {
    console.error(error);
    app.innerHTML = bootMarkup('RENDER ERROR', error.message);
  }

  pendingRender = false;
}

/* ------------------------------------------------------------------ */
/* State loading                                                      */
/* ------------------------------------------------------------------ */

async function loadStateNow() {
  try {
    await store.loadState({ silent: Boolean(store.state) });
    booted = true;
  } catch (error) {
    if (!store.state) render(true);
  }
}

async function refreshLobby() {
  try {
    const screen = await store.refreshLobby();
    if (screen === 'app') render();
  } catch (error) {
    /* the lobby keeps its last known state */
  }
}

async function refreshRooms() {
  try {
    await store.loadRooms({ silent: true });
  } catch (error) {
    /* landing keeps its last known state */
  }
}

function scheduleLoad(delay = 700) {
  if (loadTimer) return;
  loadTimer = setTimeout(() => {
    loadTimer = null;
    if (document.hidden) return;
    if (store.screen === 'app') loadStateNow();
    else if (store.screen === 'lobby') refreshLobby();
    else refreshRooms();
  }, delay);
}

/* ------------------------------------------------------------------ */
/* Dismissal effects                                                  */
/* ------------------------------------------------------------------ */

function ensureFlashLayer() {
  if (flashLayer && flashLayer.isConnected) return flashLayer;
  flashLayer = document.createElement('div');
  flashLayer.className = 'flash-layer';
  document.body.appendChild(flashLayer);
  return flashLayer;
}

function triggerDismissal(names) {
  const layer = ensureFlashLayer();
  layer.classList.remove('is-on');
  void layer.offsetWidth;
  layer.classList.add('is-on');
  setTimeout(() => layer.classList.remove('is-on'), 1900);
  const label = names.length === 1 ? names[0] : `${names.length} CONTESTANTS`;
  toast(`${label} ${names.length === 1 ? 'HAS' : 'HAVE'} BEEN DISMISSED.`, 'error');
}

function detectDismissals(state) {
  const eliminated = state.participants.filter((p) => p.status === 'eliminated');
  const ids = new Set(eliminated.map((p) => p.id));
  // The first snapshot of a room is the baseline. Pre-existing dismissals
  // should not replay the death flash every time a page is opened.
  if (!dismissalsPrimed) {
    dismissalsPrimed = true;
    seenEliminated = ids;
    return;
  }
  if (ids.size > seenEliminated.size) {
    const names = eliminated.filter((p) => !seenEliminated.has(p.id)).map((p) => p.name.toUpperCase());
    triggerDismissal(names);
  }
  seenEliminated = ids;
}

/* ------------------------------------------------------------------ */
/* Live updates                                                       */
/* ------------------------------------------------------------------ */

function stopStream() {
  if (stream) {
    try { stream.close(); } catch (error) { /* noop */ }
  }
  stream = null;
  streamRoom = '';
}

function syncStream() {
  if (store.screen !== 'app' || !store.roomCode || !store.state || !('EventSource' in window)) {
    stopStream();
    return;
  }
  if (stream && streamRoom === store.roomCode) return;
  stopStream();
  try {
    streamRoom = store.roomCode;
    stream = new EventSource(`/api/stream?room=${encodeURIComponent(store.roomCode)}`);
    stream.addEventListener('update', (event) => {
      try {
        const data = JSON.parse(event.data);
        if (!store.state || data.version !== store.state.version) scheduleLoad(250);
      } catch (error) {
        scheduleLoad(500);
      }
    });
    stream.onerror = () => {
      /* EventSource reconnects; the polling loop below is the safety net. */
    };
  } catch (error) {
    /* polling only */
  }
}

store.subscribe((state, meta) => {
  if (!store.ready) return;
  if (meta && meta.type === 'state') {
    if (lastRoomCode !== store.roomCode) {
      dismissalsPrimed = false;
      seenEliminated = new Set();
    }
    if (store.screen === 'app' && state) detectDismissals(state);
  }
  render();
  syncStream();
});

window.addEventListener('hashchange', () => {
  pendingRender = false;
  render(true);
  updateClock();
});

document.addEventListener('focusout', () => {
  if (!pendingRender) return;
  setTimeout(() => {
    if (pendingRender && !isEditing()) {
      pendingRender = false;
      render(true);
    }
  }, 260);
});

document.addEventListener('visibilitychange', () => {
  if (!document.hidden) scheduleLoad(200);
});

setInterval(updateClock, 1000);
setInterval(() => {
  if (!document.hidden) scheduleLoad(400);
}, 9000);

/* ------------------------------------------------------------------ */
/* Start                                                              */
/* ------------------------------------------------------------------ */

async function start() {
  app.innerHTML = bootMarkup('OPENING THE LOBBY');
  try {
    await store.boot();
    booted = true;
    render(true);
    if (store.screen === 'landing') landing.maybeShowFormatIntro();
    scheduleLoad(500);
  } catch (error) {
    app.innerHTML = bootMarkup('CONNECTION LOST', error.message || 'The lobby is unreachable.');
    app.querySelector('#boot-retry')?.addEventListener('click', start);
  }
}

start();
