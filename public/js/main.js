/* THE EXPERIMENT — application bootstrap, router, live updates and rendering. */

import { store } from './store.js';
import { shell, bindShell, maybeShowRules, showRules } from './components.js';
import { icon, toast, closeModal } from './ui.js';
import * as home from './views/home.js';
import * as cast from './views/participants.js';
import * as social from './views/social.js';
import * as feed from './views/feed.js';
import * as network from './views/relationships.js';
import * as control from './views/control.js';
import * as voting from './views/voting.js';
import * as admin from './views/admin.js';
import * as login from './views/login.js';

const app = document.getElementById('app');

const VALID = new Set(['home', 'participants', 'profile', 'social', 'messages', 'feed', 'relationships', 'control', 'voting', 'admin', 'login']);

let currentCleanup = null;
let lastRouteKey = '';
let pendingRender = false;
let loadTimer = null;
let booted = false;
let seenEliminated = new Set();
let dismissalsPrimed = false;
let flashLayer = null;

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

function render(force = false) {
  const state = store.state;
  if (!state) {
    if (!app.querySelector('.boot')) app.innerHTML = bootMarkup(store.loadError || 'CONNECTING TO THE ROOM', store.loadError);
    else if (store.loadError) {
      app.innerHTML = bootMarkup('CONNECTION LOST', store.loadError);
      app.querySelector('#boot-retry')?.addEventListener('click', () => loadStateNow());
    }
    return;
  }

  if (!force && isEditing()) {
    pendingRender = true;
    return;
  }

  const route = parseRoute();
  const key = routeKey(route);
  const routeChanged = key !== lastRouteKey;

  if (typeof currentCleanup === 'function') {
    try { currentCleanup(); } catch (error) { /* noop */ }
  }
  currentCleanup = null;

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
    if (routeChanged) {
      window.scrollTo(0, 0);
      lastRouteKey = key;
    } else if (scrollY > 0) {
      window.scrollTo(0, scrollY);
    }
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
    if (store.state && !booted) {
      booted = true;
      maybeShowRules();
    }
  } catch (error) {
    if (!store.state) render(true);
  }
}

function scheduleLoad(delay = 700) {
  if (loadTimer) return;
  loadTimer = setTimeout(() => {
    loadTimer = null;
    if (document.hidden) return;
    loadStateNow();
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
  // The first snapshot is the baseline. Pre-existing dismissals should not
  // replay the death flash every time the page is opened.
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

function startStream() {
  if (!('EventSource' in window)) return;
  try {
    const stream = new EventSource('/api/stream');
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

let storeAnnounced = false;

store.subscribe((state, meta) => {
  if (!state) {
    render();
    return;
  }
  detectDismissals(state);
  render();
  if (!storeAnnounced && meta && meta.type === 'state') storeAnnounced = true;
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
  app.innerHTML = bootMarkup();
  try {
    await store.loadState({ silent: false });
    booted = true;
    render(true);
    maybeShowRules();
    startStream();
  } catch (error) {
    app.innerHTML = bootMarkup('CONNECTION LOST', error.message || 'The room is unreachable.');
    app.querySelector('#boot-retry')?.addEventListener('click', loadStateNow);
  }
}

start();
