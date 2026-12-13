/* THE EXPERIMENT — host camera / drone / ZPAL mode and B-roll missions. */

import {
  icon, esc, relTime, avatar, chip, spriteFor,
} from '../ui.js';
import { store } from '../store.js';

function pickPeople(state) {
  const active = state.participants.filter((p) => p.status === 'active' || p.status === 'jury');
  const sorted = active.slice().sort((a, b) => (b.online === 'online') - (a.online === 'online'));
  return sorted.slice(0, 8);
}

function timecode() {
  const now = new Date();
  return [now.getHours(), now.getMinutes(), now.getSeconds()]
    .map((n) => String(n).padStart(2, '0')).join(':');
}

function venueScreen(state) {
  const venue = state.venue;
  const dilemma = state.active_dilemma;
  const jury = state.jury || {};
  const dr = state.camera && state.camera.meta ? state.camera.meta : {};
  const dismissedRound = (state.rounds || []).find((r) => r.dismissed_name);
  if (venue) {
    return `
      <div class="venue-screen venue-screen--live severity-${Number(venue.severity) || 2}">
        <div class="venue-screen__scan"></div>
        <div class="venue-screen__head">
          <span class="venue-screen__label"><span class="bk">[</span>LIVE EVENT<span class="bk">]</span></span>
          <span class="venue-screen__sev">SEVERITY ${Number(venue.severity) || 2}</span>
        </div>
        <div class="venue-screen__title">${esc(venue.title || 'THE VENUE')}</div>
        <div class="venue-screen__body">${esc(venue.description || 'The room has gathered.')}</div>
        <div class="venue-screen__foot">
          <span>${esc((venue.kind || 'EVENT').toUpperCase())}</span>
          <span class="dot-live">EVERY CONTESTANT IS PRESENT</span>
        </div>
      </div>`;
  }
  if (dilemma) {
    return `
      <div class="venue-screen venue-screen--dilemma">
        <div class="venue-screen__scan"></div>
        <div class="venue-screen__head"><span class="venue-screen__label"><span class="bk">[</span>DILEMMA<span class="bk">]</span></span><span class="venue-screen__sev">THE VENUE MUST DECIDE</span></div>
        <div class="venue-screen__title">${esc(dilemma.title || 'THE DILEMMA')}</div>
        <div class="venue-screen__body">${esc(dilemma.description || '')}</div>
        <div class="venue-screen__prompt">${esc(dilemma.prompt || 'The room decides together.')}</div>
      </div>`;
  }
  if (jury.active) {
    return `
      <div class="venue-screen venue-screen--jury">
        <div class="venue-screen__scan"></div>
        <div class="venue-screen__head"><span class="venue-screen__label"><span class="bk">[</span>THE JURY<span class="bk">]</span></span><span class="venue-screen__sev">YELLOW LIGHT</span></div>
        <div class="venue-screen__title">${esc((jury.pool && jury.pool.length) ? `JURY NUMBER ${jury.pool.length}` : 'NINE REMAIN')}</div>
        <div class="venue-screen__body">${esc(jury.pool && jury.pool.length ? jury.pool.slice(-1)[0].name + ' is seated on the jury.' : 'Starfallen is over. The lights stay yellow until two remain.')}</div>
      </div>`;
  }
  return `
    <div class="venue-screen">
      <div class="venue-screen__scan"></div>
      <div class="venue-screen__head"><span class="venue-screen__label"><span class="bk">[</span>THE DRONE<span class="bk">]</span></span><span class="venue-screen__sev">${dr.enabled ? 'RECORDING' : 'STANDBY'}</span></div>
      <div class="venue-screen__title">${esc(dr.location || 'THE ATRIUM')}</div>
      <div class="venue-screen__body">The camera is loose in the room. No one is safe from the wide shot.</div>
      ${dismissedRound ? `<div class="venue-screen__dismissed"><span class="bk">[</span>DISMISSED<span class="bk">]</span> ${esc(dismissedRound.dismissed_name)}</div>` : ''}
    </div>`;
}

function zpalStrip(state) {
  const people = pickPeople(state);
  const top = new Set((state.top_skulled || []).map((p) => p.id));
  return `<div class="zpal">${people.map((p, i) => `
    <a class="zpal__cam ${top.has(p.id) ? 'is-star' : ''} ${p.online === 'online' ? 'is-live' : ''}" href="#/participant/${p.id}" style="--i:${i}">
      <img src="${esc(spriteFor(p))}" alt="${esc(p.name)}" loading="lazy">
      <span class="zpal__name">${esc(p.name)}</span>
      <span class="zpal__rec">${icon('camera')}</span>
    </a>`).join('')}</div>`;
}

function overlayChat(state) {
  const typeById = new Map((state.conversations || []).map((c) => [c.id, c.type]));
  let msgs = (state.messages || []).filter((m) => typeById.get(m.conversation_id) !== 'dm');
  if (!msgs.length) return '<div class="dim mono" style="font-size:8px;letter-spacing:.1em">NO CHATTER ON THE WIRE.</div>';
  msgs = msgs.slice(-7);
  return msgs.map((m) => {
    const p = (state.participants || []).find((x) => x.id === m.sender_id);
    return `<div class="overlay-chat__row ${m.kind === 'host' ? 'is-host' : ''}">
      ${p ? avatar(p, 'avatar--sm') : '<span class="avatar avatar--sm"></span>'}
      <div><span class="overlay-chat__name">${esc(m.sender_name)}</span>
      <span class="overlay-chat__time">${relTime(m.created_at)}</span>
      <div class="overlay-chat__text">${esc(m.content)}</div></div>
    </div>`;
  }).join('');
}

function missionRow(m, host) {
  const done = m.status === 'completed';
  return `<div class="mission-row ${done ? 'is-done' : ''}">
    <span class="mission-row__kind">${esc((m.kind || 'b_roll').toUpperCase().replace('_', '-'))}</span>
    <div class="mission-row__body">
      <div class="mission-row__title">${esc(m.title)}</div>
      <div class="mission-row__desc">${esc(m.description || '')}</div>
      ${m.reward ? `<div class="mission-row__reward">${esc(m.reward)}</div>` : ''}
    </div>
    ${done ? `<span class="chip chip--green">SHOT</span>` : host ? `<button class="btn btn--sm" type="button" data-mission="${m.id}">${icon('clapper')} COMPLETE</button>` : ''}
  </div>`;
}

function recordingRow(r) {
  return `<div class="recording-row">
    <span class="recording-row__kind">${esc((r.kind || '').toUpperCase())}</span>
    <span class="recording-row__text">${esc(r.content)}</span>
    <span class="recording-row__time">${relTime(r.created_at)}</span>
  </div>`;
}

export function render(state) {
  const host = store.host;
  const cam = state.camera || {};
  const meta = cam.meta || {};
  const drone = cam.drone || {};
  const missions = cam.missions || [];
  const recordings = cam.recordings || [];
  const active = missions.filter((m) => m.status !== 'completed');
  const done = missions.filter((m) => m.status === 'completed');
  const locations = cam.locations || [];
  const enabled = Boolean(meta.enabled);

  return `
    <section class="camera-mode ${enabled ? 'is-live' : ''}">
      <div class="camera-mode__topbar">
        <div class="camera-mode__rec"><span class="rec-dot"></span>${enabled ? 'CAMERA MODE LIVE' : 'CAMERA MODE STANDBY'}</div>
        <div class="camera-mode__tc">ZPAL · ${timecode()}</div>
        <div class="camera-mode__lens">LENS ${esc(meta.mode || 'DRONE').toUpperCase()} · ${esc(meta.location || drone.location || 'THE ATRIUM')}</div>
      </div>

      <div class="camera-mode__grid">
        <div class="camera-mode__stage">
          ${venueScreen(state)}
          ${zpalStrip(state)}
          <div class="camera-mode__under">
            <span>${icon('drone')} DRONE AT ${esc(drone.location || meta.location || 'THE ATRIUM')}${drone.moving ? ' · MOVING' : ''}</span>
            <span>${state.stats.online} ONLINE · ${state.stats.active} ACTIVE</span>
          </div>
        </div>

        <aside class="camera-mode__side">
          <div class="panel overlay-panel">
            <div class="panel__head"><span class="panel__title">CHAT OVERLAY</span><span class="panel__meta">CAMERA READS EVERYTHING</span></div>
            <div class="panel__body overlay-chat">${overlayChat(state)}</div>
          </div>

          <div class="panel" style="margin-top:14px">
            <div class="panel__head"><span class="panel__title">B-ROLL MISSIONS</span><span class="panel__meta">${active.length} OPEN</span></div>
            <div class="panel__body" style="padding-top:8px">
              ${active.length ? active.map((m) => missionRow(m, host)).join('') : '<div class="empty">Every mission is in the can.</div>'}
              ${done.length ? `<div class="hairline"></div><div class="kv__k" style="margin-bottom:8px">SHOT LIST</div>${done.slice(0, 6).map((m) => missionRow(m, host)).join('')}` : ''}
            </div>
          </div>

          <div class="panel" style="margin-top:14px">
            <div class="panel__head"><span class="panel__title">RAW FOOTAGE</span><span class="panel__meta">${recordings.length} CLIPS</span></div>
            <div class="panel__body" style="padding-top:6px">
              ${recordings.length ? recordings.slice(0, 10).map(recordingRow).join('') : '<div class="dim mono" style="font-size:8px">No footage logged. The lens is clean.</div>'}
            </div>
          </div>
        </aside>
      </div>

      ${host ? `
      <div class="camera-mode__controls">
        <div class="panel">
          <div class="panel__head"><span class="panel__title">HOST LENS CONTROL</span><span class="panel__meta">THE ROOM CAN SEE THE DRONE</span></div>
          <div class="panel__body">
            <div class="row wrap" style="margin-bottom:14px">
              <button class="btn btn--sm ${enabled ? 'btn--gold' : 'btn--red'}" type="button" id="cam-toggle">${icon('camera')} ${enabled ? 'RELEASE CAMERA' : 'ENGAGE CAMERA'}</button>
              <button class="btn btn--sm" type="button" id="cam-capture">${icon('clapper')} CAPTURE B-ROLL</button>
              <button class="btn btn--sm" type="button" id="cam-mission-add">${icon('spark')} CUSTOM MISSION</button>
            </div>
            <div class="kv__k" style="margin-bottom:8px">MOVE THE DRONE</div>
            <div class="row wrap">
              ${locations.map((loc) => `<button class="btn btn--ghost btn--sm ${((drone.location || meta.location) === loc) ? 'is-active' : ''}" type="button" data-drone="${esc(loc)}">${icon('drone')} ${esc(loc)}</button>`).join('')}
            </div>
            <form class="form-row" id="cam-mission-form" style="margin-top:16px;display:none">
              <div class="field"><label for="cam-mission-title">MISSION TITLE</label><input class="input" id="cam-mission-title" maxlength="120" placeholder="B-ROLL: THE BACK STAIRWELL" autocomplete="off"></div>
              <div class="field"><label for="cam-mission-desc">BRIEF</label><input class="input" id="cam-mission-desc" maxlength="400" placeholder="What should the lens catch?" autocomplete="off"></div>
              <button class="btn btn--red btn--sm" type="submit">${icon('clapper')} ADD MISSION</button>
            </form>
          </div>
        </div>
      </div>` : `<div class="observer-note" style="margin-top:18px">${icon('eye')} OBSERVER CAMERA. THE HOST CONTROLS THE DRONE; EVERYONE CAN SEE IT MOVE.</div>`}
    </section>`;
}

export function mount(root, state) {
  if (!store.host) return undefined;
  const cam = state.camera || {};
  const meta = cam.meta || {};
  const simple = async (action, payload, message) => {
    try {
      await store.action(action, payload);
      if (message) {
        const { toast } = await import('../ui.js');
        toast(message, 'ok');
      }
    } catch (error) {
      const { toast } = await import('../ui.js');
      toast(error.message, 'error');
    }
  };

  root.querySelector('#cam-toggle')?.addEventListener('click', () => {
    simple('camera', { enabled: !meta.enabled, mode: meta.mode || 'drone', location: meta.location || 'THE ATRIUM' }, meta.enabled ? 'Camera released.' : 'Camera is live.');
  });
  root.querySelector('#cam-capture')?.addEventListener('click', () => {
    simple('camera_capture', {
      content: 'B-roll captured from the drone.',
      location: (cam.drone && cam.drone.location) || (meta.location) || 'THE ATRIUM',
    }, 'B-roll captured.');
  });
  root.querySelectorAll('[data-drone]').forEach((button) => {
    button.addEventListener('click', () => {
      simple('drone', { location: button.dataset.drone, moving: true }, `Drone moved to ${button.dataset.drone}.`);
    });
  });
  root.querySelectorAll('[data-mission]').forEach((button) => {
    button.addEventListener('click', () => {
      simple('mission_complete', { mission_id: Number(button.dataset.mission) }, 'Mission marked as shot.');
    });
  });
  const form = root.querySelector('#cam-mission-form');
  root.querySelector('#cam-mission-add')?.addEventListener('click', () => {
    if (form) form.style.display = form.style.display === 'none' ? '' : 'none';
  });
  form?.addEventListener('submit', async (event) => {
    event.preventDefault();
    const title = root.querySelector('#cam-mission-title')?.value.trim();
    if (!title) return;
    const description = root.querySelector('#cam-mission-desc')?.value.trim() || '';
    await simple('mission_add', { title, description, kind: 'b_roll', reward: 'Host footage' }, 'Mission added.');
  });
  return undefined;
}
